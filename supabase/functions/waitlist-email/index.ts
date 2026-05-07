// ============================================================
// Supabase Edge Function: Waitlist Confirmation Email
// Triggers automatically via Postgres Webhook on INSERT to 'waitlist'
// Deploy: supabase functions deploy waitlist-email --no-verify-jwt
// Secrets: supabase secrets set RESEND_API_KEY=re_123...
// ============================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    
    // Extract the newly inserted email from the Postgres Webhook payload
    const email = body?.record?.email;

    if (!email) {
      throw new Error("Missing email in payload");
    }

    if (!RESEND_API_KEY) {
      throw new Error("Missing RESEND_API_KEY environment variable. Run: supabase secrets set RESEND_API_KEY=your_key");
    }

    console.log(`Preparing to send waitlist confirmation email to: ${email}`);

    // Call Resend API
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        // IMPORTANT: If you have not verified applysync.io on Resend yet, 
        // you MUST use: "Acme <onboarding@resend.dev>"
        from: "ApplySync <onboarding@resend.dev>",
        to: email, // Resend only allows sending to the email registered on your account if domain is unverified
        subject: "You're on the ApplySync Waitlist! 🚀",
        html: `
          <div style="font-family: 'Inter', Helvetica, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #111;">
            <h1 style="color: #ff4d4d; margin-bottom: 24px; font-size: 28px; letter-spacing: -0.5px;">Welcome to the inner circle! 🎉</h1>
            <p style="font-size: 16px; line-height: 1.6; margin-bottom: 16px;">Thanks for securing your spot on the ApplySync waitlist! We are heads down fine-tuning our AI engine to bring you the future of automated job applications.</p>
            <p style="font-size: 16px; line-height: 1.6; margin-bottom: 32px;">You will be the first to know the exact moment the Chrome Extension is live and ready for download.</p>
            
            <div style="margin: 32px 0; padding: 24px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
               <p style="font-size: 15px; color: #334155; margin: 0; line-height: 1.6;"><strong>Pro Tip:</strong> Keep your resume updated and watch your inbox. We'll be sending out early-access invites in batches very soon!</p>
            </div>
            
            <p style="font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 24px;">The ApplySync Team<br><a href="https://applysync.io" style="color: #ff4d4d; text-decoration: none; font-weight: 500;">applysync.io</a></p>
          </div>
        `,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
       console.error("Resend API Error:", data);
       throw new Error(data.message || "Error sending email via Resend");
    }

    console.log(`Successfully sent email to ${email}. ID: ${data.id}`);

    return new Response(JSON.stringify({ success: true, message: "Email sent successfully", data }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("Webhook processing error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
