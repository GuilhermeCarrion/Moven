import { ReplyButton, SendResult, WhatsAppClient } from "./types";

export class MockWhatsAppClient implements WhatsAppClient {
  async sendTemplate(
    to: string,
    template: string,
    variables: string[] = [],
    buttons: string[] = [],
  ): Promise<SendResult> {
    console.log(
      `[WA-MOCK] template "${template}" -> ${to}`,
      variables,
      buttons,
    );
    return { id: `mock-${Date.now()}`, waId: to };
  }

  async sendText(to: string, text: string): Promise<SendResult> {
    console.log(`[WA-MOCK] texto -> ${to}: ${text}`);
    return { id: `mock-${Date.now()}`, waId: to };
  }

  async sendButtons(
    to: string,
    text: string,
    buttons: ReplyButton[],
  ): Promise<SendResult> {
    console.log(`[WA-MOCK] botões -> ${to}: ${text}`, buttons);
    return { id: `mock-${Date.now()}`, waId: to };
  }
}
