// ============================================================
// Supabase Edge Function: Razorpay Webhook
// Verifies payment and upgrades user plan to "pro".
// Deploy: supabase functions deploy razorpay-webhook --no-verify-jwt
// Secrets: supabase secrets set RAZORPAY_WEBHOOK_SECRET=whsec_...
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { createHmac } from "https://deno.land/std@0.208.0/crypto/mod.ts"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-razorpay-signature",
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") || Deno.env.get("razorpay_test_key_secret")!
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // 1. Get raw body and signature
    const rawBody = await req.text()
    const signature = req.headers.get("x-razorpay-signature")

    if (!signature) {
      return new Response(JSON.stringify({ error: "Missing signature" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // 2. Verify HMAC SHA-256 signature
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(webhookSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    )
    const signatureBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody))
    const expectedSignature = Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")

    if (expectedSignature !== signature) {
      console.error("Signature mismatch")
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // 3. Parse the event
    const event = JSON.parse(rawBody)
    const eventType = event?.event

    console.log(`Razorpay event received: ${eventType}`)

    // 4. Handle payment.captured
    if (eventType === "payment.captured" || eventType === "payment_link.paid") {
      const payment = event?.payload?.payment?.entity || event?.payload?.payment_link?.entity
      const customerEmail = payment?.email || payment?.customer?.email || payment?.notes?.email

      if (!customerEmail) {
        console.error("No customer email found in webhook payload")
        return new Response(JSON.stringify({ error: "No email in payload" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      console.log(`Upgrading user: ${customerEmail}`)

      // Find the user by email in profiles
      const { data: profile, error: findError } = await supabase
        .from("profiles")
        .select("id")
        .eq("email", customerEmail)
        .single()

      if (findError || !profile) {
        console.error(`Profile not found for email: ${customerEmail}`)
        return new Response(JSON.stringify({ error: "User not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      // Upgrade to Pro
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          plan: "pro",
          updated_at: new Date().toISOString(),
        })
        .eq("id", profile.id)

      if (updateError) {
        console.error("Failed to update plan:", updateError)
        return new Response(JSON.stringify({ error: "Failed to upgrade" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      console.log(`✅ User ${customerEmail} upgraded to Pro!`)
    }

    // Always return 200 to acknowledge receipt
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  } catch (err) {
    console.error("Webhook error:", err)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
