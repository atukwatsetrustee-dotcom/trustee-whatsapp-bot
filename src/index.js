export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Meta Webhook Verification
    if (request.method === "GET") {
      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token");
      const challenge = url.searchParams.get("hub.challenge");

      if (mode === "subscribe" && token === env.VERIFY_TOKEN) {
        return new Response(challenge, { status: 200 });
      }
      return new Response("Forbidden", { status: 403 });
    }

    // 2. Incoming WhatsApp Events
    if (request.method === "POST") {
      const body = await request.json().catch(() => null);
      const entry = body?.entry?.[0];
      const change = entry?.changes?.[0];
      const value = change?.value;
      const message = value?.messages?.[0];

      if (!message || message.type !== "text") {
        return new Response("OK", { status: 200 });
      }

      const from = message.from;
      const phoneNumberId = value?.metadata?.phone_number_id || env.PHONE_NUMBER_ID;
      const userText = message.text?.body || "";

      try {
        const replyText = await askGemini(userText, env.GEMINI_API_KEY);
        await sendWhatsAppMessage({
          phoneNumberId,
          to: from,
          text: replyText,
          token: env.WHATSAPP_TOKEN,
        });
      } catch (err) {
        console.error("Bot error:", err);
      }

      return new Response("OK", { status: 200 });
    }

    return new Response("Method Not Allowed", { status: 405 });
  },
};

async function askGemini(prompt, apiKey) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are Trustee customer care assistant. Reply clearly, politely, and concisely.\n\nUser: ${prompt}`,
              },
            ],
          },
        ],
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini error: ${res.status}`);
  }

  const data = await res.json();
  return (
    data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
    "Sorry, I couldn't process that right now."
  );
}

async function sendWhatsAppMessage({ phoneNumberId, to, text, token }) {
  const res = await fetch(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: text },
      }),
    }
  );

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`WhatsApp API error: ${res.status} ${errBody}`);
  }
}

