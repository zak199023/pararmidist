import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !serviceKey || !anonKey) {
      console.error("Missing Supabase environment variables");
      return response({ error: "Configuration serveur incorrecte." }, 500);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Public checkout accepts the project's publishable API key; signed-in
    // customers may additionally send a user access token.
    const apiKey = req.headers.get("apikey");
    const publishableKey = "sb_publishable_AF7DhI63sGlRQXtnGZ3l-w_9EBLu1yQ";
    if (!apiKey || (apiKey !== anonKey && apiKey !== publishableKey)) {
      return response({ error: "Clé API invalide." }, 401);
    }

    let userId: string | null = null;
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "").trim();

    // Supabase JS may use the publishable API key as the default bearer token.
    // Only validate a distinct bearer token as a signed-in customer's session.
    if (token && token !== anonKey && token !== apiKey) {
      const authClient = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await authClient.auth.getUser(token);
      if (error || !data.user) {
        return response({ error: "Session client invalide. Veuillez vous reconnecter." }, 401);
      }
      userId = data.user.id;
    }

    const body = await req.json();
    if (!body || typeof body !== "object") return response({ error: "Requête invalide." }, 400);
    const customer = body.customer;
    const items = body.items;
    if (!customer || typeof customer !== "object") {
      return response({ error: "Informations client manquantes." }, 400);
    }
    if (!Array.isArray(items) || items.length < 1 || items.length > 40) {
      return response({ error: "Panier invalide." }, 400);
    }

    const { data, error } = await admin.rpc("create_order_secure", {
      p_customer: customer,
      p_items: items,
      p_user_id: userId,
    });

    if (error) {
      console.error("Order creation error:", error.message);
      const message = error.message || "";
      if (message.includes("Stock insuffisant")) return response({ error: message }, 409);
      if (message.includes("Ville non desservie")) return response({ error: message }, 400);
      if (message.includes("indisponible")) return response({ error: message }, 409);
      if (
        message.includes("obligatoires") ||
        message.includes("invalide") ||
        message.includes("introuvable")
      ) return response({ error: message }, 400);
      return response({ error: "Impossible d'enregistrer la commande." }, 500);
    }

    // Generate the invoice reference immediately after the secure order insert.
    // The database service key stays server-side and is never returned to the browser.
    const createdAt = data?.created_at ? new Date(data.created_at) : new Date();
    const invoiceNumber = `FAC-${createdAt.getFullYear()}-${data?.order_number || String(data?.id || "").slice(0, 8).toUpperCase()}`;
    let invoiceSaved = null;
    if (data?.id) {
      const { data: saved, error: invoiceError } = await admin
        .from("orders")
        .update({ invoice_number: invoiceNumber, invoiced_at: new Date().toISOString() })
        .eq("id", data.id)
        .is("invoice_number", null)
        .select("invoice_number,invoiced_at")
        .maybeSingle();
      if (invoiceError) {
        console.error("Invoice numbering error:", invoiceError.message);
      } else {
        invoiceSaved = saved;
      }
    }

    const order = {
      ...data,
      invoice_number: invoiceSaved?.invoice_number || data?.invoice_number || invoiceNumber,
      invoiced_at: invoiceSaved?.invoiced_at || data?.invoiced_at || new Date().toISOString(),
    };

    return response({
      success: true,
      message: "Commande enregistrée et facture numérotée.",
      order,
    });
  } catch (err) {
    console.error("Unexpected order error:", err);
    return response({ error: "Une erreur est survenue lors de la commande." }, 500);
  }
});