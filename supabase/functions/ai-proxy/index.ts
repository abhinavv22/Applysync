// ============================================================
// Supabase Edge Function: AI Proxy
// Routes all LLM calls through the server to hide the API key.
// Deploy: supabase functions deploy ai-proxy --no-verify-jwt
// Secrets: supabase secrets set OPENAI_API_KEY=sk-...
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    // 1. Validate the user's JWT
    const authHeader = req.headers.get("Authorization")
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    const openaiApiKey = Deno.env.get("OPENAI_API_KEY")!

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Verify the JWT and get the user
    const token = authHeader.replace("Bearer ", "")
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Invalid or expired token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // 2. Check user credits
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("credits, plan")
      .eq("id", user.id)
      .single()

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: "User profile not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Pro users get unlimited; Free users need credits
    if (profile.plan !== "pro" && profile.credits <= 0) {
      return new Response(JSON.stringify({ error: "No credits remaining. Upgrade to Pro for unlimited access." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // 3. Parse the request body
    const { messages, model, temperature, max_tokens, response_format, action } = await req.json()

    if (!messages || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "Invalid request: 'messages' array required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // 4. Forward to OpenAI
    const openaiResponse = await fetch(OPENAI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiApiKey}`,
      },
      body: JSON.stringify({
        model: model || "gpt-4o",
        messages,
        temperature: temperature ?? 0.3,
        max_tokens: max_tokens ?? 4096,
        ...(response_format ? { response_format } : {}),
      }),
    })

    if (!openaiResponse.ok) {
      const errText = await openaiResponse.text()
      return new Response(JSON.stringify({ error: `OpenAI error: ${errText}` }), {
        status: openaiResponse.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const aiResult = await openaiResponse.json()

    // 5. Deduct credit (skip for Pro users)
    if (profile.plan !== "pro") {
      await supabase.rpc("deduct_credit", { user_uuid: user.id })
    } else {
      // Still log usage for Pro users (no credit deduction)
      await supabase.from("usage_logs").insert({
        user_id: user.id,
        action: action || "autofill",
        credits_used: 0,
      })
    }

    // 6. Return the AI response
    return new Response(JSON.stringify(aiResult), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
