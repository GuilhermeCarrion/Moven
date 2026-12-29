import { createHash } from "crypto";
import { ReplyButton, SendResult, WhatsAppClient } from "./types";

const API_VERSION = "v27.0";

export class CloudWhatsAppClient implements WhatsAppClient {
  constructor(
    private token = process.env.WHATSAPP_TOKEN!,
    private phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!,
  ) {}

  private async post(body: {
    to: string;
    [key: string]: unknown;
  }): Promise<SendResult> {
    const res = await fetch(
      `https://graph.facebook.com/${API_VERSION}/${this.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      // Impressão do token (não revela o token): compare com a da sua máquina para saber se o env é o esperado
      const tokenHash = createHash("sha256")
        .update(this.token)
        .digest("hex")
        .slice(0, 8);
      throw new Error(
        `WhatsApp API ${res.status} (número ${this.phoneNumberId}, token ${tokenHash}/${this.token.length}): ${JSON.stringify(data)}`,
      );
    }
    return {
      id: data.messages?.[0]?.id ?? "unknown",
      waId: data.contacts?.[0]?.wa_id ?? body.to,
    };
  }

  async sendTemplate(
    to: string,
    template: string,
    variables: string[] = [],
    buttons: string[] = [],
  ): Promise<SendResult> {
    const body = {
      type: "body",
      parameters: variables.map((v) => ({ type: "text", text: v })),
    };
    const quickReplies = buttons.map((payload, i) => ({
      type: "button",
      sub_type: "quick_reply",
      index: String(i),
      parameters: [{ type: "payload", payload }],
    }));

    return this.post({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: template,
        language: { code: "pt_BR" },
        components: [...(variables.length ? [body] : []), ...quickReplies],
      },
    });
  }

  async sendText(to: string, text: string): Promise<SendResult> {
    return this.post({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    });
  }

  async sendButtons(
    to: string,
    text: string,
    buttons: ReplyButton[],
  ): Promise<SendResult> {
    return this.post({
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text },
        action: {
          buttons: buttons.map((reply) => ({ type: "reply", reply })),
        },
      },
    });
  }
}
