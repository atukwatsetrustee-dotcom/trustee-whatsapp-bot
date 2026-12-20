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
      const userText = message.text?.body;
      console.log(`Received WhatsApp message from ${from}: ${userText}`);

      return new Response("EVENT_RECEIVED", { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  },
};
