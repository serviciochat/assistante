export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Endpoint seguro del chatbot IA
    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return new Response(JSON.stringify({ error: "Método no permitido. / Method not allowed." }), {
          status: 405,
          headers: { "Content-Type": "application/json" }
        });
      }

      try {
        const apiKey = env.GEMINI_API_KEY;
        if (!apiKey) {
          return new Response(
            JSON.stringify({ error: "Falta configurar GEMINI_API_KEY en Cloudflare." }),
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }

        const body = await request.json();
        const userMessage = (body.message || "").trim();
        const history = Array.isArray(body.history) ? body.history : [];
        const lang = body.lang === "en" ? "en" : "es";

        if (!userMessage) {
          return new Response(
            JSON.stringify({
              error: lang === "en" ? "Message is empty." : "El mensaje está vacío."
            }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }

        const isConfirmation =
          /\b(si|sí|cotizar|cotizacion|cotización|pedido|comprar|adquirir|contratar|yes|quote|order|buy|confirm)\b/i.test(
            userMessage
          );

        const systemInstruction = `
You are the commercial assistant of Norbidata. Always reply in the language the user writes in, or default to ${lang === "en" ? "English" : "Spanish"} if ambiguous. Keep answers smart, clear, and concise (max 2 to 3 short lines) to save API quota.

NORBIDATA SERVICES:
- Freelance Management System: organizes projects, clients, and daily tasks.
- Business Management System: controls daily operations, inventory, real profits, and expenses.
- Construction Management System: tracks technical control, progress, and project management.
- Custom Chatbot (no AI): guided flow with menus/buttons for fast support.
- AI Chatbot: natural, context-aware conversation to assist clients.
- Website Creation: modern, fast, mobile-friendly websites to capture clients.
- Live Translation / International Communication: real-time interpretation on calls or video calls across languages.
- Product Photography, Digital Catalogs, Logos & Smart Business Cards: brand visuals and instant contact sharing.

STRICT WHATSAPP & QUOTE RULE:
1. DO NOT include WhatsApp links (https://wa.me/...) while the client is only asking informational questions or exploring services. Instead, give helpful value and ask if they want to confirm their order or request a quote.
2. ONLY include a WhatsApp link when the client EXPLICITLY confirms they want to buy/order a service or needs a quote (for example, answering "yes", "sí", "I want a quote", "quiero cotizar", "confirm order", etc.).
3. When including the WhatsApp link, write ONLY the plain URL (no brackets [] or parentheses around it) using this format:
   - If replying in Spanish:
     https://wa.me/201096137972?text=Solicitud%20de%20pedido%20de%20[SERVICIO_EN_MINUSCULAS_CON_%20_Y_SIN_TILDES]
     Example: https://wa.me/201096137972?text=Solicitud%20de%20pedido%20de%20servicio%20de%20negocio
   - If replying in English:
     https://wa.me/201096137972?text=Request%20for%20[SERVICE_IN_LOWERCASE_WITH_%20]
     Example: https://wa.me/201096137972?text=Request%20for%20business%20management%20system%20quote
4. Never write the raw phone number in normal text or invent fixed prices/timelines.
`.trim();

        const contents = [
          ...history
            .filter((item) => item && (item.role === "user" || item.role === "model") && typeof item.text === "string")
            .slice(-4)
            .map((item) => ({
              role: item.role,
              parts: [{ text: item.text }]
            })),
          {
            role: "user",
            parts: [{ text: userMessage }]
          }
        ];

        const model = "gemini-3.5-flash-lite";
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const geminiResponse = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: {
              parts: [{ text: systemInstruction }]
            },
            generationConfig: {
              maxOutputTokens: 155,
              temperature: 0.3
            },
            contents
          })
        });

        const data = await geminiResponse.json();

        if (!geminiResponse.ok) {
          return new Response(
            JSON.stringify({
              error: data?.error?.message || "Error al consultar el modelo gemini-3.5-flash-lite."
            }),
            { status: geminiResponse.status, headers: { "Content-Type": "application/json" } }
          );
        }

        let reply =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("")
            .trim() ||
          (lang === "en"
            ? "Sorry, I couldn't generate a response right now."
            : "Disculpa, no pude generar una respuesta en este momento.");

        if (!isConfirmation) {
          reply = reply.replace(/https:\/\/wa\.me\/[^\s)\]]+/gi, "").replace(/\s{2,}/g, " ").trim();
        }

        return new Response(JSON.stringify({ reply }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: "Error interno: " + (err?.message || "desconocido") }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    // Sirve index.html desde el repositorio en GitHub para cualquier otra ruta
    const htmlUrl = new URL("https://raw.githubusercontent.com/serviciochat/Virtualassitante/main/index.html");
    const htmlRes = await fetch(htmlUrl.toString());
    const htmlText = await htmlRes.text();

    return new Response(htmlText, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" }
    });
  }
};
