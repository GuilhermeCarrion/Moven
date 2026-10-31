// Contato comercial (mesmo telefone do rodapé)
export const WHATSAPP_URL = "https://wa.me/5518997254407";
export const waText = (text: string) => `${WHATSAPP_URL}?text=${encodeURIComponent(text)}`;
