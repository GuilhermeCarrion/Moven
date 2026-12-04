import type { FormEvent } from "react";

export const onlyDigits = (v: string) => v.replace(/\D/g, "");

export function formatPhone(value: string): string {
  const d = (value ?? "").replace(/\D/g, "");
  if (d.length === 11)
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return value; //formato inesperado
}

// Máscaras de digitação: reaplicadas a cada tecla (aceitam valor parcial)
export const maskCpf = (v: string) =>
  v
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");

export const maskDate = (v: string) =>
  v
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/(\d{2})(\d)/, "$1/$2")
    .replace(/(\d{2})(\d)/, "$1/$2");

// (18) 99999-0000 ou (18) 3333-4444. Colado do WhatsApp vem com +55
export const maskPhone = (v: string) => {
  const d = onlyDigits(v.replace(/^\s*\+55/, "")).slice(0, 11);
  if (d.length > 10) return d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (d.length > 6) return d.replace(/(\d{2})(\d{4})(\d+)/, "($1) $2-$3");
  if (d.length > 2) return d.replace(/(\d{2})(\d+)/, "($1) $2");
  return d && `(${d}`;
};

export const maskTime = (v: string) =>
  onlyDigits(v)
    .slice(0, 4)
    .replace(/(\d{2})(\d)/, "$1:$2");

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const TIME_PATTERN = TIME_RE.source; // a mesma regra no aviso do navegador
export const TIME_HINT = "Digite hora e minuto, no formato 00:00";

// Reaplica a máscara deixando o cursor depois do mesmo dígito (senão ele pula pro fim ao corrigir no meio)
function applyMask(input: HTMLInputElement, mask: (v: string) => string) {
  const before = onlyDigits(input.value.slice(0, input.selectionStart ?? 0)).length;
  input.value = mask(input.value);
  let pos = 0;
  for (let seen = 0; seen < before && pos < input.value.length; pos++)
    if (/\d/.test(input.value[pos])) seen++;
  input.setSelectionRange(pos, pos);
}

const MASKS = {
  cpf: { apply: maskCpf, placeholder: "000.000.000-00", inputMode: "numeric" },
  phone: { apply: maskPhone, placeholder: "(00) 00000-0000", inputMode: "tel" },
  date: { apply: maskDate, placeholder: "DD/MM/AAAA", inputMode: "numeric" },
  time: { apply: maskTime, placeholder: "00:00", inputMode: "numeric" },
} as const;

/**
 * Props de um campo com máscara, em qualquer input: <Input {...masked("cpf")} {...register("cpf")} />.
 * O onInput roda antes do onChange do form, que já lê o valor formatado. A máscara é só da tela:
 * quem converte para o formato da API são os campos de schemas/fields.ts.
 */
export const masked = (name: keyof typeof MASKS) => ({
  placeholder: MASKS[name].placeholder,
  inputMode: MASKS[name].inputMode,
  onInput: (e: FormEvent<HTMLInputElement>) =>
    applyMask(e.currentTarget, MASKS[name].apply),
});

/** Limita um input type="number" (ele ignora maxLength): dígitos inteiros e casas decimais. */
export const limitNumber =
  (maxInt: number, maxDec = 0) =>
  (e: FormEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const [int, dec] = input.value.split(".");
    const next =
      maxDec && dec !== undefined
        ? `${int.slice(0, maxInt)}.${dec.slice(0, maxDec)}`
        : int.slice(0, maxInt);
    if (next !== input.value) input.value = next;
  };

// Existe no calendário e é de 1900 em diante. "31/02" não passa: new Date viraria 03/03 sem avisar
export function isRealDate(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return (
    iso >= "1900" &&
    !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === iso
  );
}

export const isBirthDate = (iso: string) =>
  isRealDate(iso) && iso <= new Date().toISOString().slice(0, 10);

// Digitado "20/05/1995" -> "1995-05-20" (o que a API e o banco esperam). null se não existir
export function brDateToIso(v: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return isRealDate(iso) ? iso : null;
}

// Do banco para o campo. Só a parte da data: nascimento é meia-noite UTC e no fuso local cairia no dia anterior
export const isoToBrDate = (iso?: string | null) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "";

export function formatCpf(value: string): string {
  const d = (value ?? "").replace(/\D/g, "");
  if (d.length !== 11) return value;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}
