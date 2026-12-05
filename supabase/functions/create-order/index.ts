import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const normalizeCity = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Configuration serveur Supabase manquante.");
    const admin = createClient(url, serviceKey);

    const authHeader = req.headers.get("Authorization") ?? "";
    let customerUserId: string | null = null;
    if (authHeader.startsWith("Bearer ")) {
      const { data: authData } = await admin.auth.getUser(authHeader.slice(7));
      customerUserId = authData.user?.id ?? null;
    }

    const body = await req.json();
    const customer = body.customer ?? {};
    if (body.terms_accepted !== true) {
      return Response.json({ error: "Veuillez accepter les Conditions Générales de Vente." }, { status: 400, headers: cors });
    }

    const name = String(customer.customer_name ?? "").trim();
    const phone = String(customer.phone ?? "").trim();
    const city = String(customer.city ?? "").trim();
    const address = String(customer.address ?? "").trim();
    const email = String(customer.email ?? "").trim();
    const notes = String(customer.notes ?? "").trim();

    if (name.length < 2 || name.length > 120 || phone.length < 6 || phone.length > 30 ||
        !/^[+0-9 ()-]+$/.test(phone) || city.length < 2 || city.length > 100 ||
        address.length < 5 || address.length > 500 || notes.length > 1000) {
      return Response.json({ error: "Vérifiez le nom, le téléphone, la ville et l'adresse de livraison." }, { status: 400, headers: cors });
    }
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return Response.json({ error: "Adresse e-mail invalide." }, { status: 400, headers: cors });
    }

    const rawItems = body.items ?? [];
    if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 40) {
      return Response.json({ error: "Panier invalide." }, { status: 400, headers: cors });
    }

    const quantities = new Map<string, number>();
    for (const item of rawItems) {
      const id = String(item.product_id ?? "");
      const qty = Number(item.quantity);
      if (!id || !Number.isInteger(qty) || qty < 1 || qty > 50) {
        return Response.json({ error: "Article ou quantité invalide." }, { status: 400, headers: cors });
      }
      const combined = (quantities.get(id) ?? 0) + qty;
      if (combined > 50) {
        return Response.json({ error: "La quantité maximale par produit est de 50." }, { status: 400, headers: cors });
      }
      quantities.set(id, combined);
    }

    const ids = [...quantities.keys()];
    const { data: products, error: productsError } = await admin
      .from("products").select("id,name,sku,price,published,stock").in("id", ids);
    if (productsError) throw productsError;
    if (!products || products.length !== ids.length) {
      return Response.json({ error: "Un produit du panier est introuvable." }, { status: 400, headers: cors });
    }

    // Calcul identique à cette version de la boutique : prix catalogue +10 %, puis remise de 15 %.
    // Le prix stocké dans products.price n'est jamais modifié.
    let subtotalBeforeDiscount = 0;
    let discountAmount = 0;
    let merchandiseTotal = 0;
    const items = [];

    for (const product of products) {
      const quantity = quantities.get(product.id)!;
      if (!product.published) {
        return Response.json({ error: `Produit indisponible : ${product.name}` }, { status: 400, headers: cors });
      }
      if (Number(product.stock ?? 0) < quantity) {
        return Response.json({ error: `Stock insuffisant pour : ${product.name}` }, { status: 409, headers: cors });
      }
      const catalogUnitPrice = round2(Number(product.price));
      if (!Number.isFinite(catalogUnitPrice) || catalogUnitPrice <= 0) {
        return Response.json({ error: `Prix invalide pour : ${product.name}` }, { status: 400, headers: cors });
      }
      const referenceUnitPrice = round2(catalogUnitPrice * 1.10);
      const unitPrice = round2(referenceUnitPrice * 0.85);
      const unitDiscount = round2(referenceUnitPrice - unitPrice);
      const lineDiscount = round2(unitDiscount * quantity);
      const lineTotal = round2(unitPrice * quantity);
      subtotalBeforeDiscount += round2(referenceUnitPrice * quantity);
      discountAmount += lineDiscount;
      merchandiseTotal += lineTotal;
      items.push({
        product_id: product.id,
        name: product.name,
        sku: product.sku,
        quantity,
        catalog_unit_price: catalogUnitPrice,
        base_unit_price: referenceUnitPrice,
        unit_price: unitPrice,
        discount_rate: 15,
        line_discount: lineDiscount,
        line_total: lineTotal,
        product_promotion_applied: false,
      });
    }

    subtotalBeforeDiscount = round2(subtotalBeforeDiscount);
    discountAmount = round2(discountAmount);
    merchandiseTotal = round2(merchandiseTotal);

    // Tarifs actifs de Supabase ; villes non listées : 50 DH.
    const { data: rates, error: ratesError } = await admin
      .from("shipping_rates").select("city,shipping_fee").eq("is_active", true);
    if (ratesError) throw ratesError;
    const cityRate = (rates ?? []).find((rate) => normalizeCity(rate.city) === normalizeCity(city));
    const shippingFee = cityRate ? round2(Number(cityRate.shipping_fee)) : 50;
    const total = round2(merchandiseTotal + shippingFee);

    const orderNumber = `RMD-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const order = {
      order_number: orderNumber,
      user_id: customerUserId,
      customer_name: name,
      phone,
      email: email || null,
      city,
      address,
      notes: notes || null,
      terms_accepted: true,
      terms_accepted_at: new Date().toISOString(),
      items,
      // Respecte les contraintes existantes : avant remise = sous-total + remise.
      subtotal: merchandiseTotal,
      subtotal_before_discount: subtotalBeforeDiscount,
      discount_amount: discountAmount,
      discount_rate: 15,
      shipping_fee: shippingFee,
      total,
      payment_method: "cash_on_delivery",
      payment_status: "unpaid",
      status: "pending",
    };

    const { data: savedOrder, error: insertError } = await admin
      .from("orders").insert(order).select("*").single();
    if (insertError) throw insertError;

    // Réserve le stock avec les mouvements déjà utilisés par le mécanisme de restitution
    // automatique lors de l'annulation d'une commande.
    const movements = [...quantities.entries()].map(([productId, quantity]) => ({
      product_id: productId,
      order_id: savedOrder.id,
      movement_type: "sale",
      quantity_change: -quantity,
      reason: `Vente — commande ${orderNumber}`,
      reference_key: `sale:${savedOrder.id}:${productId}`,
      created_by: customerUserId,
    }));
    const { error: stockError } = await admin.from("stock_movements").insert(movements);
    if (stockError) {
      // L'insertion groupée est transactionnelle. On marque la commande annulée
      // si le stock n'a pas pu être réservé ; aucun mouvement partiel n'est conservé.
      await admin.from("orders").update({ status: "cancelled" }).eq("id", savedOrder.id);
      return Response.json({ error: "Stock insuffisant ou indisponible. La commande n'a pas été validée." }, { status: 409, headers: cors });
    }

    return Response.json({ order: savedOrder }, { status: 200, headers: cors });
  } catch (error) {
    console.error("create-order error:", error);
    return Response.json({ error: "Impossible d'enregistrer la commande. Vérifiez les informations et réessayez." }, { status: 500, headers: cors });
  }
});
