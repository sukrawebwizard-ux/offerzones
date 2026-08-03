import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type InviteRequest = {
  shopId: string;
  email: string;
  shopName: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error("Missing Supabase function environment variables.");
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Missing authorization header." }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return json({ error: "Invalid session." }, 401);
    }

    const { data: adminProfile, error: adminError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (adminError || adminProfile?.role !== "admin") {
      return json({ error: "Only admins can invite shop owners." }, 403);
    }

    const { shopId, email, shopName } = (await req.json()) as InviteRequest;

    if (!shopId || !email || !shopName) {
      return json({ error: "shopId, email, and shopName are required." }, 400);
    }

    const redirectTo = `${req.headers.get("origin") ?? Deno.env.get("SITE_URL") ?? ""}/reset-password`;

    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: {
        full_name: shopName,
      },
    });

    if (inviteError) {
      const { data: resetData, error: resetError } = await adminClient.auth.resetPasswordForEmail(email, {
        redirectTo,
      });

      if (resetError) {
        return json({ error: inviteError.message }, 400);
      }

      const { data: existingProfile } = await adminClient
        .from("profiles")
        .select("id")
        .eq("email", email)
        .single();

      if (existingProfile?.id) {
        await adminClient
          .from("profiles")
          .update({ role: "shop_owner", full_name: shopName })
          .eq("id", existingProfile.id);

        await adminClient
          .from("shops")
          .update({ owner_id: existingProfile.id })
          .eq("id", shopId);
      }

      return json({ data: resetData, mode: "password_reset" });
    }

    const ownerId = inviteData.user?.id;

    if (ownerId) {
      await adminClient
        .from("profiles")
        .update({
          role: "shop_owner",
          full_name: shopName,
          email,
        })
        .eq("id", ownerId);

      await adminClient
        .from("shops")
        .update({ owner_id: ownerId })
        .eq("id", shopId);
    }

    await adminClient.from("shop_invites").insert({
      email,
      shop_name: shopName,
      token: crypto.randomUUID(),
      role: "shop_owner",
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      used: false,
    });

    return json({ data: inviteData, mode: "invite" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unknown error." }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}
