import assert from "node:assert/strict";
import { studentSchema } from "../schemas/students.schema";
import { readSheet, toImport } from "./studentImport";

// CPFs inventados que passam no dígito verificador
const HEAD =
  "Email Address\tNome completo\tCPF\tData de nascimento\tCelular (Whatsapp)\tAltura\tPeso (Mín: 40kg / Máx: 110kg)";
const tsv = (...rows: string[]) => [HEAD, ...rows].join("\r\n");
const none = new Set<string>();

// Colado do Google Planilhas: zero do CPF, +55, metros e vírgula; 25/12 prova que a coluna é dia/mês
const br = readSheet(
  tsv(
    "Ana@Mail.com\tAna  Souza\t1234567890\t25/12/1990\t+55 (18) 99999-0000\t1,65\t62,5 kg",
    "\tBia Lima\t529.982.247-25\t05/06/1995\t018 3333-4444\t170cm\t70",
  ),
  none,
);
assert.equal(br.error, undefined);
const [ana, bia] = br.rows;
assert.equal(ana.status, "pronta");
assert.equal(ana.line, 2);
assert.deepEqual(ana.student, {
  email: "ana@mail.com",
  name: "Ana Souza",
  cpf: "01234567890",
  birthDate: "1990-12-25",
  phone: "18999990000",
  heightCm: 165,
  weightKg: 62.5,
});
assert.equal(ana.cells[3].read, "25 de dezembro de 1990");
assert.equal(bia.status, "pronta"); // 05/06 sem aviso: a coluna já provou dia/mês
assert.equal(bia.student.birthDate, "1995-06-05");
assert.equal(bia.student.phone, "1833334444");
assert.equal(bia.student.email, undefined);

// Planilha em inglês: 12/25 prova mês/dia, então 5/6 é 6 de maio
const us = readSheet(
  tsv(
    "\tAna Souza\t52998224725\t12/25/1990\t18999990000\t165\t60",
    "\tBia Lima\t11144477735\t5/6/1995\t18999990001\t165\t60",
  ),
  none,
);
assert.equal(us.rows[0].student.birthDate, "1990-12-25");
assert.equal(us.rows[1].student.birthDate, "1995-05-06");
assert.equal(us.rows[1].cells[3].read, "6 de maio de 1995");

// Sem pista na coluna: lê dia/mês e avisa (entra mesmo assim)
const doubt = readSheet(
  tsv("\tAna Souza\t52998224725\t05/06/1995\t18999990000\t165\t60"),
  none,
).rows[0];
assert.equal(doubt.status, "aviso");
assert.match(doubt.reason, /^Nascimento: Pode ser dia\/mês/);
assert.equal(doubt.student.birthDate, "1995-06-05");

// Erros: os limites vêm do mesmo schema do cadastro
const errs = readSheet(
  tsv(
    "\tSem DDD\t52998224725\t\t99999-0000\t165\t60",
    "\tPesada\t11144477735\t\t18999990000\t1,65\t111",
    "\tBaixa\t12345678909\t\t18999990000\t1,35\t60",
    "\tFutura\t23456789092\t01/01/2999\t18999990000\t165\t60",
    "\tSem CPF\t\t\t18999990000\t165\t60",
    "x\tE-mail ruim\t09876543229\t31/02/1990\t18999990000\t165\t60",
  ),
  none,
).rows;
assert.ok(errs.every((r) => r.status === "erro"));
assert.equal(errs[0].reason, "Celular: Faltou o DDD. Ex.: (18) 99999-0000");
assert.equal(errs[1].reason, "Peso: O peso máximo para a prática é de 110 kg");
assert.equal(
  errs[2].reason,
  "Altura: A altura mínima para a prática é de 140cm",
);
assert.equal(errs[3].reason, "Nascimento: Data de nascimento inválida");
assert.equal(errs[4].reason, "CPF: Em branco");
assert.equal(errs[5].reason, "E-mail: Email Invalido"); // o primeiro problema vai no motivo...
assert.equal(errs[5].cells[3].error, "Essa data não existe no calendário"); // ...o resto, no detalhe

// Dígitos do CPF errados: entra com aviso
const typo = readSheet(
  tsv("\tAna Souza\t52998224700\t\t18999990000\t165\t60"),
  none,
).rows[0];
assert.equal(typo.status, "aviso");
assert.match(typo.reason, /^CPF: Os dígitos não conferem/);

// Já cadastrado ganha até de erro (não vai ser tocado); CPF repetido: vale a última linha
const again = readSheet(
  tsv(
    "\tJá existe\t52998224725\t\t\t165\t60",
    "\tPrimeira\t11144477735\t\t18999990000\t165\t60",
    "\tÚltima\t111.444.777-35\t\t18999990000\t165\t60",
  ),
  new Set(["52998224725"]),
).rows;
assert.deepEqual(
  again.map((r) => r.status),
  ["cadastrada", "repetida", "pronta"],
);
assert.equal(again[1].reason, "CPF repetido: vale a linha 4");

// Linha em branco no meio (resposta apagada): o número continua o da planilha
const gap = readSheet(
  tsv(
    "\tAna Souza\t52998224725\t\t18999990000\t165\t60",
    "\t\t\t\t\t\t",
    "\tBia Lima\t11144477735\t\t18999990000\t165\t60",
  ),
  none,
).rows;
assert.deepEqual(
  gap.map((r) => r.line),
  [2, 4],
);

// .csv: ponto e vírgula (Excel em português) e vírgula com aspas (Google), com BOM e quebra de linha na célula
const semi = readSheet(
  `\uFEFFNome;CPF;Celular;Altura;Peso\n"Ana\nSouza";52998224725;18999990000;1,65;60\n`,
  none,
);
assert.equal(semi.rows[0].student.name, "Ana Souza");
assert.equal(semi.rows[0].student.heightCm, 165);
const comma = readSheet(
  `Nome,CPF,Celular,Altura,Peso\n"Souza, Ana","529.982.247-25",18999990000,"1,65","62,5"`,
  none,
);
assert.equal(comma.rows[0].student.name, "Souza, Ana");
assert.equal(comma.rows[0].student.weightKg, 62.5);

// Sem a linha dos títulos (ou faltando coluna obrigatória): recusa a planilha inteira
assert.match(
  readSheet(
    "Ana Souza\t52998224725\t18999990000\t165\t60\nBia\t1\t2\t3\t4",
    none,
  ).error!,
  /^Não achei a coluna de Nome, CPF, Celular, Altura, Peso/,
);
assert.match(readSheet(HEAD, none).error!, /pelo menos um aluno/);

// Só pronta e aviso vão para a API, e passam no schema dela
const sent = toImport([...br.rows, doubt, ...errs, ...again]);
assert.deepEqual(
  sent.map((s) => s.name),
  ["Ana Souza", "Bia Lima", "Ana Souza", "Última"],
);
assert.ok(sent.every((s) => studentSchema.safeParse(s).success));

console.log("studentImport: ok");
