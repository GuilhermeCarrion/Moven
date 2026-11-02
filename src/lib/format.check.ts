import assert from "node:assert/strict";
import { studentLoginSchema } from "../schemas/studentAuth.schema";
import { studentSchema } from "../schemas/students.schema";
import { birthDateField, cpfField, phoneField } from "../schemas/fields";
import {
  brDateToIso,
  isBirthDate,
  isoToBrDate,
  maskCpf,
  maskDate,
  maskPhone,
  maskTime,
} from "./format";

// Máscaras: formatam parcial e param no máximo que o zod aceita
assert.equal(maskCpf("1234"), "123.4");
assert.equal(maskCpf("123456789012345"), "123.456.789-01");
assert.equal(maskPhone("1"), "(1");
assert.equal(maskPhone("18"), "(18");
assert.equal(maskPhone("189"), "(18) 9");
assert.equal(maskPhone("1899999"), "(18) 9999-9");
assert.equal(maskPhone("1833334444"), "(18) 3333-4444");
assert.equal(maskPhone("18999990000999"), "(18) 99999-0000");
assert.equal(maskPhone("+55 18 99999-0000"), "(18) 99999-0000"); // colado do WhatsApp
assert.equal(maskPhone("55999990000"), "(55) 99999-0000"); // DDD 55 digitado continua inteiro
assert.equal(maskDate("20051995999"), "20/05/1995");
assert.equal(maskTime("0"), "0");
assert.equal(maskTime("08001"), "08:00");

// Data digitada vira o formato do banco; o que não existe não passa (new Date viraria outro dia)
assert.equal(brDateToIso("20/05/1995"), "1995-05-20");
assert.equal(brDateToIso("29/02/2024"), "2024-02-29");
for (const bad of ["31/02/2000", "29/02/2026", "00/01/2000", "01/13/2000", "01/01/0026", "20/05", ""])
  assert.equal(brDateToIso(bad), null, bad);
assert.equal(isoToBrDate("1995-05-20T00:00:00.000Z"), "20/05/1995");
assert.equal(isoToBrDate(null), "");
assert.equal(isBirthDate("1995-05-20"), true);
assert.equal(isBirthDate("2999-01-01"), false);

// Campos do form: o que sai é o que a API espera
assert.equal(cpfField.parse("123.456.789-01"), "12345678901");
assert.equal(cpfField.safeParse("123.456.789-0").success, false);
assert.equal(phoneField.parse("(18) 99999-0000"), "18999990000");
assert.equal(phoneField.parse("(18) 3333-4444"), "1833334444");
assert.equal(phoneField.safeParse("(18) 9999").success, false);
assert.equal(birthDateField.parse("20/05/1995"), "1995-05-20");
assert.equal(birthDateField.parse(""), undefined);
assert.equal(birthDateField.parse(undefined), undefined);
assert.equal(birthDateField.safeParse("31/02/2000").success, false);
assert.equal(birthDateField.safeParse("01/01/2999").success, false);

// Ida e volta: o form manda, a API grava meia-noite UTC e o login do portal compara o mesmo dia
const sent = birthDateField.parse("20/05/1995") as string;
const api = studentSchema.shape.birthDate.parse(sent) as Date;
assert.equal(api.toISOString(), "1995-05-20T00:00:00.000Z");
assert.equal(api.toISOString().slice(0, 10), studentLoginSchema.shape.birthDate.parse("1995-05-20"));
assert.equal(isoToBrDate(api.toISOString()), "20/05/1995");

// A API só aceita AAAA-MM-DD: "05/06/1995" viraria 6 de maio sem ninguém perceber
for (const bad of ["20/05/1995", "05/06/1995", "2026-02-31", "1995-05-20T00:00:00.000Z", "2999-01-01"])
  assert.equal(studentSchema.shape.birthDate.safeParse(bad).success, false, bad);
assert.equal(studentSchema.shape.birthDate.parse(undefined), undefined);

console.log("format: ok");
