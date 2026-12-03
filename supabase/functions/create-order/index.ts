import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const normalizeCity = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Configuration serveur indisponible." }, 500);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let customerUserId: string | null = null;
    const authHeader = req.headers.get("Authorization") ?? "";
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const { data, error } = await admin.auth.getUser(token);
        if (error || !data.user) return json({ error: "Session client invalide. Reconnectez-vous." }, 401);
        customerUserId = data.user.id;
      }
    }

    const body = await req.json();
    if (!body || typeof body !== "object") return json({ error: "Requête invalide." }, 400);
    if (body.terms_accepted !== true) return json({ error: "Veuillez accepter les conditions de commande." }, 400);

    const paymentMethod = body.payment_method ?? "cash_on_delivery";
    if (paymentMethod !== "cash_on_delivery") {
      return json({ error: "Le paiement en ligne CMI n'est pas encore activé. Choisissez le paiement à la livraison." }, 400);
    }

    const customer = body.customer ?? {};
    const rawItems = body.items ?? [];
    if (
      typeof customer.customer_name !== "string" ||
      typeof customer.phone !== "string" ||
      typeof customer.city !== "string" ||
      typeof customer.address !== "string"
    ) {
      return json({ error: "Nom, téléphone, ville et adresse sont obligatoires." }, 400);
    }

    const customerName = customer.customer_name.trim();
    const customerPhone = customer.phone.trim();
    const customerCity = customer.city.trim();
    const customerAddress = customer.address.trim();
    const customerEmail = typeof customer.email === "string" ? customer.email.trim() : "";
    const customerNotes = typeof customer.notes === "string" ? customer.notes.trim() : "";

    if (customerName.length < 2 || customerName.length > 120) {
      return json({ error: "Le nom doit contenir entre 2 et 120 caractères." }, 400);
    }
    if (customerPhone.length < 6 || customerPhone.length > 30 || !/^[+0-9 ()-]+$/.test(customerPhone)) {
      return json({ error: "Veuillez saisir un numéro de téléphone valide." }, 400);
    }
    if (customerCity.length < 2 || customerCity.length > 100) {
      return json({ error: "La ville doit contenir entre 2 et 100 caractères." }, 400);
    }
    if (customerAddress.length < 5 || customerAddress.length > 500) {
      return json({ error: "L'adresse doit contenir entre 5 et 500 caractères." }, 400);
    }
    if (customerEmail && (customerEmail.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(customerEmail))) {
      return json({ error: "Veuillez saisir une adresse e-mail valide." }, 400);
    }
    if (customerNotes.length > 1000) {
      return json({ error: "Les remarques ne doivent pas dépasser 1 000 caractères." }, 400);
    }
    if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 40) {
      return json({ error: "Panier invalide." }, 400);
    }

    const quantities = new Map<string, number>();
    for (const item of rawItems) {
      const id = String(item?.product_id ?? "");
      const quantity = Number(item?.quantity);
      if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
        return json({ error: "Article ou quantité invalide." }, 400);
      }
      const combined = (quantities.get(id) ?? 0) + quantity;
      if (combined > 50) return json({ error: "La quantité maximale par produit est de 50." }, 400);
      quantities.set(id, combined);
    }

    const ids = [...quantities.keys()];
    const { data: products, error: productsError } = await admin
      .from("products")
      .select("id,name,sku,price,promo_price,published")
      .in("id", ids);
    if (productsError) throw productsError;
    if (!products || products.length !== ids.length) {
      return json({ error: "Un produit du panier est introuvable." }, 400);
    }

    const { data: campaign, error: campaignError } = await admin
      .from("promotion_settings")
      .select("active,discount_rate,starts_at,ends_at")
      .eq("id", 1)
      .maybeSingle();
    if (campaignError) throw campaignError;

    const now = Date.now();
    const campaignActive = !!campaign?.active &&
      (!campaign.starts_at || now >= new Date(campaign.starts_at).getTime()) &&
      (!campaign.ends_at || now <= new Date(campaign.ends_at).getTime());
    const rawCampaignRate = campaignActive ? Number(campaign.discount_rate || 0) : 0;
    const campaignRate = Number.isFinite(rawCampaignRate)
      ? Math.max(0, Math.min(90, rawCampaignRate))
      : 0;

    let subtotalBeforeDiscount = 0;
    let discountAmount = 0;
    let discountedLines = 0;
    const orderItems = [];

    for (const product of products) {
      const quantity = quantities.get(product.id)!;
      if (!product.published) return json({ error: `Produit indisponible : ${product.name}` }, 400);

      if (product.price === null || product.price === undefined || !Number.isFinite(Number(product.price)) || Number(product.price) < 0) {
        return json({ error: `Prix non défini pour le produit : ${product.name}` }, 400);
      }
      const normalPrice = Number(product.price);
      const hasProductPromotion = product.promo_price !== null &&
        product.promo_price !== undefined &&
        Number(product.promo_price) > 0 &&
        Number(product.promo_price) < normalPrice;
      const baseUnitPrice = normalPrice;
      const lineRate = hasProductPromotion ? 0 : campaignRate;
      const unitPrice = hasProductPromotion ? Number(product.promo_price) : round2(normalPrice * (1 - lineRate / 100));
      const unitDiscount = round2(baseUnitPrice - unitPrice);
      const lineDiscount = round2(unitDiscount * quantity);
      const lineTotal = round2(unitPrice * quantity);

      subtotalBeforeDiscount += round2(baseUnitPrice * quantity);
      discountAmount += lineDiscount;
      if (lineRate > 0) discountedLines++;

      orderItems.push({
        product_id: product.id,
        name: product.name,
        sku: product.sku,
        quantity,
        base_unit_price: baseUnitPrice,
        unit_price: unitPrice,
        discount_rate: lineRate,
        line_discount: lineDiscount,
        line_total: lineTotal,
        product_promotion_applied: hasProductPromotion,
      });
    }

    subtotalBeforeDiscount = round2(subtotalBeforeDiscount);
    discountAmount = round2(discountAmount);

    const { data: rates, error: ratesError } = await admin
      .from("shipping_rates")
      .select("city,shipping_fee")
      .eq("is_active", true);
    if (ratesError) throw ratesError;

    const normalizedCity = normalizeCity(customerCity);
    const shippingRate = normalizedCity === "casablanca"
      ? 0
      : Number(rates?.find((rate) => normalizeCity(rate.city) === normalizedCity)?.shipping_fee ?? 50);
    if (!Number.isFinite(shippingRate) || shippingRate < 0) {
      return json({ error: "Les frais de livraison de cette ville sont momentanément indisponibles." }, 400);
    }
    const subtotal = round2(Math.max(0, subtotalBeforeDiscount - discountAmount));
    const total = round2(subtotal + shippingRate);
    const orderNumber = `PRD-${new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14)}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

    const order = {
      user_id: customerUserId,
      order_number: orderNumber,
      terms_accepted: true,
      terms_accepted_at: new Date().toISOString(),
      customer_name: customerName,
      phone: customerPhone,
      email: customerEmail || null,
      city: customerCity,
      address: customerAddress,
      notes: customerNotes || null,
      items: orderItems,
      subtotal_before_discount: subtotalBeforeDiscount,
      discount_amount: discountAmount,
      discount_rate: discountedLines > 0 ? campaignRate : 0,
      subtotal,
      shipping_fee: shippingRate,
      total,
      payment_method: "cash_on_delivery",
      payment_status: "unpaid",
      status: "pending",
    };

    const { data: savedOrder, error: insertError } = await admin
      .from("orders")
      .insert(order)
      .select("*")
      .single();
    if (insertError) throw insertError;

    return json({ order: savedOrder });
  } catch (error) {
    console.error("create-order failed:", error);
    return json({ error: "Impossible d'enregistrer la commande. Vérifiez les informations et réessayez." }, 500);
  }
});
