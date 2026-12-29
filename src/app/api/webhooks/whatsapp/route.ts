import { handleWebhookValue, WebhookValue } from "@/server/whatsapp/inbound";
import { isValidSignature } from "@/server/whatsapp/signature";
import { NextResponse } from "next/server";

// GET - Verificação da Meta
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  // Sem hub.mode nao é verificação - resposta: 200 neutro
  if (!mode) return new Response("ok", { status: 200 });

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 }); //devolve aviso
  }

  return new Response("Forbidden", { status: 403 });
}

type WebhookBody = {
  entry?: { changes?: { value?: Partial<WebhookValue> }[] }[];
};

// POST - recebe as mensagens
export async function POST(req: Request) {
  //Corpo CRU (bytes exatos) - necessário para validar a assinatura
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  // Assinatura inválida: ignora em silencio (não processa, não revela nada)
  if (!isValidSignature(rawBody, signature)) {
    console.warn("[webhook] assinatura inválida");
    return NextResponse.json({ received: true }, { status: 200 });
  }

  try {
    const body: WebhookBody = JSON.parse(rawBody);
    // A Meta pode mandar vários eventos juntos: um com erro não derruba os outros
    for (const { value } of (body.entry ?? []).flatMap((e) => e.changes ?? []))
      if (value?.metadata)
        await handleWebhookValue(value as WebhookValue).catch((e) =>
          console.error("[webhook] erro no evento:", e),
        );
  } catch (e) {
    console.error("[webhook] erro ao processar:", e);
  }

  // SEMPRE responde 200 rápido, mesmo com erro. Se não a Meta reenvia
  return NextResponse.json({ received: true }, { status: 200 });
}
