import { formatCpf, formatPhone, isRealDate, onlyDigits } from "@/lib/format";
import { studentSchema } from "@/schemas/students.schema";
import type { z } from "zod";

export type ImportStudent = z.input<typeof studentSchema>;
export type ImportStatus = "pronta" | "aviso" | "erro" | "cadastrada" | "repetida";

export interface ImportCell {
  label: string;
  raw: string; // como veio da planilha
  read: string; // como o sistema leu
  error?: string; // não entra: o que corrigir
  warn?: string; // entra, mas vale conferir
}

export interface ImportRow {
  line: number; // linha na planilha (a 1 é a dos títulos)
  status: ImportStatus;
  reason: string;
  cells: ImportCell[];
  student: Partial<ImportStudent>;
}

type Order = "dm" | "md" | null;
type Read = { value?: string | number; read?: string; error?: string; warn?: string };

// Células coladas do Excel/Planilhas vêm com tab; .csv com vírgula, ou ponto e vírgula no Excel em português
function parseTable(text: string): string[][] {
  const first = text.split("\n", 1)[0];
  const sep = first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  rows.push([...row, cell]);
  return rows;
}

// Dígito verificador do CPF (o cálculo da Receita)
function cpfOk(d: string) {
  if (/^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += +d[i] * (n + 1 - i);
    return ((sum * 10) % 11) % 10;
  };
  return dv(9) === +d[9] && dv(10) === +d[10];
}

function readCpf(v: string): Read {
  const d = onlyDigits(v);
  if (d.length < 9 || d.length > 11)
    return { error: "O CPF precisa ter 11 números. Se a planilha mostra 1,23E+10, formate a coluna como texto." };
  const cpf = d.padStart(11, "0"); // a planilha apaga o zero do começo
  return {
    value: cpf,
    read: formatCpf(cpf),
    warn: cpfOk(cpf) ? undefined : "Os dígitos não conferem. Confira com o aluno: o CPF é o login do portal.",
  };
}

function readPhone(v: string): Read {
  let d = onlyDigits(v);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2); // +55
  if (d.startsWith("0")) d = d.slice(1); // 018...
  if (d.length < 10) return { error: "Faltou o DDD. Ex.: (18) 99999-0000" };
  if (d.length > 11) return { error: "Número longo demais. Ex.: (18) 99999-0000" };
  return { value: d, read: formatPhone(d) };
}

// "1,65 m" -> 1.65 | "62,5 kg" -> 62.5 | sem número -> NaN
const num = (v: string) => parseFloat(v.replace(",", ".").replace(/[^\d.]/g, ""));

function readHeight(v: string): Read {
  const n = num(v);
  if (Number.isNaN(n)) return { error: "Sem número. Ex.: 1,65 ou 165" };
  const cm = Math.round(n < 3 ? n * 100 : n); // 1,65 veio em metros
  return { value: cm, read: `${cm} cm` };
}

function readWeight(v: string): Read {
  const kg = num(v);
  if (Number.isNaN(kg)) return { error: "Sem número. Ex.: 62,5" };
  return { value: kg, read: `${String(kg).replace(".", ",")} kg` };
}

const DMY = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/;
const YMD = /^(\d{4})-(\d{1,2})-(\d{1,2})\b/;

// Ordem da coluna inteira: um "31/05" em qualquer linha prova dia/mês; um "05/31", mês/dia
function dateOrder(values: string[]): Order {
  let dm = false;
  let md = false;
  for (const v of values) {
    const m = DMY.exec(v.trim());
    if (m && +m[1] > 12) dm = true;
    if (m && +m[2] > 12) md = true;
  }
  if (dm === md) return null; // nenhuma pista, ou as duas (coluna misturada)
  return dm ? "dm" : "md";
}

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

function readDate(v: string, order: Order): Read {
  let y: string, m: string, d: string;
  let warn: string | undefined;
  const iso = YMD.exec(v);
  const br = DMY.exec(v);

  if (iso) [, y, m, d] = iso;
  else if (br) {
    const [, a, b] = br;
    y = br[3];
    // Sem pista na coluna, a própria linha decide; se nem ela decide, vale dia/mês e avisa
    const monthFirst = order ? order === "md" : +b > 12;
    [d, m] = monthFirst ? [b, a] : [a, b];
    if (!order && +a <= 12 && +b <= 12 && a !== b)
      warn = "Pode ser dia/mês ou mês/dia. Li como dia/mês: confira por extenso. O nascimento é a senha do portal.";
  } else return { error: "Não entendi a data. Use DD/MM/AAAA" };

  const out = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  if (!isRealDate(out)) return { error: "Essa data não existe no calendário" };
  return { value: out, read: longDate(out), warn };
}

const FIELDS: {
  key: keyof ImportStudent;
  label: string;
  header: RegExp;
  required?: boolean;
  read: (v: string, order: Order) => Read;
}[] = [
  { key: "email", label: "E-mail", header: /mail/, read: (v) => ({ value: v.toLowerCase() }) },
  { key: "name", label: "Nome", header: /nome/, required: true, read: (v) => ({ value: v.replace(/\s+/g, " ") }) },
  { key: "cpf", label: "CPF", header: /cpf/, required: true, read: readCpf },
  { key: "birthDate", label: "Nascimento", header: /nasc/, read: readDate },
  { key: "phone", label: "Celular", header: /celular|telefone|whats/, required: true, read: readPhone },
  { key: "heightCm", label: "Altura", header: /altura/, required: true, read: readHeight },
  { key: "weightKg", label: "Peso", header: /peso/, required: true, read: readWeight },
];

// "Endereço de E-mail" -> "endereco de e-mail"
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function readLine(r: string[], line: number, col: Record<string, number>, order: Order): ImportRow {
  const student: Record<string, string | number | undefined> = {};
  const cells: ImportCell[] = FIELDS.map((f) => {
    const raw = (r[col[f.key]] ?? "").trim();
    if (!raw) return { label: f.label, raw, read: "", error: f.required ? "Em branco" : undefined };
    const { value, read, error, warn } = f.read(raw, order);
    student[f.key] = value;
    return { label: f.label, raw, read: read ?? String(value ?? ""), error, warn };
  });

  // Os limites (altura, peso, nome, e-mail, data no futuro) são os mesmos do cadastro: vêm do schema
  const parsed = studentSchema.safeParse(student);
  for (const issue of parsed.error?.issues ?? []) {
    const cell = cells[FIELDS.findIndex((f) => f.key === issue.path[0])];
    if (cell) cell.error ??= issue.message;
  }

  const bad = cells.find((c) => c.error) ?? cells.find((c) => c.warn);
  return {
    line,
    status: bad?.error ? "erro" : bad ? "aviso" : "pronta",
    reason: bad ? `${bad.label}: ${bad.error ?? bad.warn}` : "",
    cells,
    student,
  };
}

/** Lê a planilha colada (ou o .csv) e classifica cada linha. existing = CPFs que a academia já tem. */
export function readSheet(text: string, existing: Set<string>): { rows: ImportRow[]; error?: string } {
  const [head = [], ...body] = parseTable(text.replace(/^﻿/, ""));

  const col = Object.fromEntries(FIELDS.map((f) => [f.key, head.findIndex((h) => f.header.test(norm(h)))]));
  const missing = FIELDS.filter((f) => f.required && col[f.key] < 0).map((f) => f.label);
  if (missing.length)
    return { rows: [], error: `Não achei a coluna de ${missing.join(", ")}. A primeira linha precisa ser a dos títulos.` };

  const order = dateOrder(body.map((r) => r[col.birthDate] ?? ""));
  const rows = body
    .map((r, i) => (r.some((c) => c.trim()) ? readLine(r, i + 2, col, order) : null)) // i + 2: pula os títulos
    .filter((row) => row !== null);
  if (!rows.length) return { rows, error: "Cole a planilha com a linha dos títulos e pelo menos um aluno." };

  // Quem já existe não é tocado; CPF repetido na planilha: vale a última linha
  const last = new Map(rows.map((row) => [row.student.cpf, row.line]));
  for (const row of rows) {
    const cpf = row.student.cpf;
    if (cpf && existing.has(cpf)) {
      row.status = "cadastrada";
      row.reason = "CPF já cadastrado na academia";
    } else if (cpf && last.get(cpf) !== row.line) {
      row.status = "repetida";
      row.reason = `CPF repetido: vale a linha ${last.get(cpf)}`;
    }
  }
  return { rows };
}

// O que vai para a API: pronta e aviso
export const toImport = (rows: ImportRow[]) =>
  rows.filter((r) => r.status === "pronta" || r.status === "aviso").map((r) => r.student as ImportStudent);
