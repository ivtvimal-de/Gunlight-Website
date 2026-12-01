const DEFAULT_RECIPIENT_EMAIL = "jeroneenterprises@gmail.com";
const OUTBOUND_TIMEOUT_MS = 10000;

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getEnquiryRecipientEmail() {
  const configured = String(process.env.ENQUIRY_TO_EMAIL || "").trim().toLowerCase();
  if (configured && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configured)) {
    return configured;
  }
  return DEFAULT_RECIPIENT_EMAIL;
}

function buildEmailContent(enquiry, recipientEmail) {
  const enquiryType = enquiry.type || "General Enquiry";
  const subject = `New GunLite Website Enquiry (${enquiryType}) — ${enquiry.name}`;
  const submittedAt = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const text = [
    "New Enquiry from GunLite Website",
    "--------------------------------",
    `Recipient: ${recipientEmail}`,
    `Name: ${enquiry.name}`,
    `Phone: ${enquiry.phone}`,
    `Email: ${enquiry.email || "Not provided"}`,
    `Enquiry Type: ${enquiryType}`,
    `Submitted At: ${submittedAt} IST`,
    "",
    "Message:",
    enquiry.message,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e6e6e1;border-radius:12px;overflow:hidden;background:#ffffff;color:#14161a;">
      <div style="background:#14161a;color:#ffffff;padding:18px 24px;">
        <p style="margin:0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#ff6b7a;font-weight:700;">GunLite Website Enquiry</p>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">${escapeHtml(enquiryType)}</h2>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr>
            <td style="padding:8px 0;color:#6b727c;width:130px;vertical-align:top;">Name</td>
            <td style="padding:8px 0;font-weight:600;">${escapeHtml(enquiry.name)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#6b727c;vertical-align:top;">Phone</td>
            <td style="padding:8px 0;font-weight:600;">${escapeHtml(enquiry.phone)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#6b727c;vertical-align:top;">Email</td>
            <td style="padding:8px 0;">${enquiry.email ? escapeHtml(enquiry.email) : "<span style='color:#6b727c;'>Not provided</span>"}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#6b727c;vertical-align:top;">Enquiry Type</td>
            <td style="padding:8px 0;">${escapeHtml(enquiryType)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#6b727c;vertical-align:top;">Received (IST)</td>
            <td style="padding:8px 0;">${escapeHtml(submittedAt)}</td>
          </tr>
        </table>
        <div style="margin-top:16px;padding:14px 16px;border-radius:10px;background:#fafaf8;border:1px solid #e6e6e1;">
          <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#6b727c;">Customer Message</p>
          <p style="margin:0;font-size:14px;line-height:1.6;white-space:pre-line;">${escapeHtml(enquiry.message)}</p>
        </div>
      </div>
    </div>
  `;

  return { subject, text, html };
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTBOUND_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaResend({ recipientEmail, enquiry, subject, text, html }) {
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) return null;

  const fromEmail =
    String(process.env.RESEND_FROM_EMAIL || "").trim() ||
    "GunLite Website <onboarding@resend.dev>";

  const res = await fetchWithTimeout("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [recipientEmail],
      subject,
      text,
      html,
      ...(enquiry.email ? { reply_to: enquiry.email } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      delivered: false,
      configured: true,
      provider: "resend",
      error: `Resend HTTP ${res.status}: ${errText.slice(0, 200)}`,
    };
  }

  return { delivered: true, configured: true, provider: "resend", error: "" };
}

async function sendViaBrevo({ recipientEmail, enquiry, subject, text, html }) {
  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) return null;

  const senderEmail =
    String(process.env.BREVO_FROM_EMAIL || "").trim() || recipientEmail;

  const res = await fetchWithTimeout("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "GunLite Website", email: senderEmail },
      to: [{ email: recipientEmail, name: "Jerone Enterprises" }],
      subject,
      textContent: text,
      htmlContent: html,
      ...(enquiry.email
        ? { replyTo: { email: enquiry.email, name: enquiry.name } }
        : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      delivered: false,
      configured: true,
      provider: "brevo",
      error: `Brevo HTTP ${res.status}: ${errText.slice(0, 200)}`,
    };
  }

  return { delivered: true, configured: true, provider: "brevo", error: "" };
}

async function sendViaWebhook({ recipientEmail, enquiry, subject, text, html }) {
  const webhookUrl = String(process.env.ENQUIRY_WEBHOOK_URL || "").trim();
  if (!webhookUrl) return null;

  if (!/^https:\/\//i.test(webhookUrl)) {
    return {
      delivered: false,
      configured: true,
      provider: "webhook",
      error: "ENQUIRY_WEBHOOK_URL must use https://",
    };
  }

  const webhookSecret = String(process.env.ENQUIRY_WEBHOOK_SECRET || "").trim();
  const res = await fetchWithTimeout(webhookUrl, {
    method: "POST",
    redirect: "follow",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      to: recipientEmail,
      name: enquiry.name,
      email: enquiry.email,
      phone: enquiry.phone,
      type: enquiry.type,
      message: enquiry.message,
      subject,
      text,
      html,
      ...(webhookSecret ? { secret: webhookSecret } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      delivered: false,
      configured: true,
      provider: "webhook",
      error: `Webhook HTTP ${res.status}: ${errText.slice(0, 200)}`,
    };
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = await res.json().catch(() => null);
    if (body && body.ok === false) {
      return {
        delivered: false,
        configured: true,
        provider: "webhook",
        error: String(body.error || "Webhook returned ok=false").slice(0, 200),
      };
    }
  }

  return { delivered: true, configured: true, provider: "webhook", error: "" };
}

/**
 * Send an enquiry notification over HTTPS (compatible with Render free tier)
 * to the configured company email (defaults to jeroneenterprises@gmail.com).
 */
export async function sendEnquiryEmail(enquiry) {
  const recipientEmail = getEnquiryRecipientEmail();
  const { subject, text, html } = buildEmailContent(enquiry, recipientEmail);
  const ctx = { recipientEmail, enquiry, subject, text, html };

  const providers = [sendViaResend, sendViaBrevo, sendViaWebhook];
  let lastResult = null;

  for (const attempt of providers) {
    try {
      const result = await attempt(ctx);
      if (!result) continue;
      if (result.delivered) {
        return { ...result, recipientEmail };
      }
      lastResult = result;
    } catch (err) {
      lastResult = {
        delivered: false,
        configured: true,
        provider: attempt.name,
        error: err?.message || "Mail transport error",
      };
    }
  }

  if (lastResult) {
    return { ...lastResult, recipientEmail };
  }

  return {
    delivered: false,
    configured: false,
    provider: "",
    recipientEmail,
    error: "No HTTPS mail provider key configured on server.",
  };
}
