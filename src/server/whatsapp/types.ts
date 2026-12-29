export interface SendResult {
  id: string; // id da mensagem na Meta (wamid) -> liga os status à mensagem
  waId: string; // contato canonico devolvido pela Meta -> chave da mensagem
}

export interface InboundMessage {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  button?: { payload: string; text: string };
  interactive?: { button_reply?: { id: string; title: string } };
}

// id: o que volta no toque. title: o texto do botão (a Meta aceita até 20 caracteres)
export type ReplyButton = { id: string; title: string };

export interface WhatsAppClient {
  // Proativo (fora da janela de 24h) -> exige template aprovado
  // buttons: o que cada botão devolve no toque, na ordem do template
  sendTemplate(
    to: string,
    template: string,
    variables?: string[],
    buttons?: string[],
  ): Promise<SendResult>;

  // Resposta livre (dentro da janela de 24h)
  sendText(to: string, text: string): Promise<SendResult>;

  // Pergunta com até 3 botões (dentro da janela de 24h, sem template)
  sendButtons(
    to: string,
    text: string,
    buttons: ReplyButton[],
  ): Promise<SendResult>;
}
