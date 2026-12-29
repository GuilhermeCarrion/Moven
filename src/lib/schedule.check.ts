import assert from "node:assert/strict";
import {
  addDays,
  cancelNotice,
  dayEnd,
  dispatchAt,
  isoDay,
  reminderAt,
  reminderCutoffMin,
  upcomingOccurrences,
} from "./schedule";

const now = new Date("2026-10-19T15:00:00Z"); // segunda 19/10, 12:00 em SP
const terca7 = { weekday: 2, time: "07:00" };

const occ = upcomingOccurrences([terca7], now);
assert.equal(occ[0].startAt.toISOString(), "2026-10-20T10:00:00.000Z"); // ter 07:00 SP = 10:00 UTC
assert.equal(occ.length, 5); // 20/10, 27/10, 03/11, 10/11, 17/11

// aula de hoje que já passou não entra (seg 07:00 com "agora" = seg 12:00)
assert.equal(
  upcomingOccurrences([{ weekday: 1, time: "07:00" }], now, 0).length,
  0,
);

// Disparos: horários em SP (-03:00), "agora" bem antes de tudo
const sp = (s: string) => new Date(`${s}:00-03:00`);
const q = { quietStart: "22:00", quietEnd: "07:00" };
const antes = sp("2026-11-01T12:00");
const iso = (d: Date) => d.toISOString();

assert.equal(
  iso(dispatchAt(sp("2026-11-10T19:00"), q, antes)),
  iso(sp("2026-11-10T19:00")),
); // fora do bloqueio
assert.equal(
  iso(dispatchAt(sp("2026-11-10T07:00"), q, antes)),
  iso(sp("2026-11-10T07:00")),
); // fim não bloqueia
// aula às 14:00 com 12h de antecedência cairia às 02:00: sai às 21:00 da véspera
assert.equal(
  iso(dispatchAt(sp("2026-11-10T02:00"), q, antes)),
  iso(sp("2026-11-09T21:00")),
);
assert.equal(
  iso(dispatchAt(sp("2026-11-09T22:00"), q, antes)),
  iso(sp("2026-11-09T21:00")),
); // início bloqueia
assert.equal(
  iso(dispatchAt(sp("2026-11-09T23:30"), q, antes)),
  iso(sp("2026-11-09T21:00")),
);

// O momento já passou: sai agora, ou no fim do bloqueio se agora também é bloqueio
const tarde = sp("2026-11-09T18:00");
assert.equal(iso(dispatchAt(sp("2026-11-09T10:00"), q, tarde)), iso(tarde));
assert.equal(
  iso(dispatchAt(sp("2026-11-09T20:00"), q, sp("2026-11-10T03:00"))),
  iso(sp("2026-11-10T07:00")),
);
assert.equal(
  iso(dispatchAt(sp("2026-11-09T20:00"), q, sp("2026-11-09T23:30"))),
  iso(sp("2026-11-10T07:00")),
);
// a véspera já passou (reservou às 21:30 uma aula das 14:00): sai agora, ainda antes do bloqueio
assert.equal(
  iso(dispatchAt(sp("2026-11-10T02:00"), q, sp("2026-11-09T21:30"))),
  iso(sp("2026-11-09T21:30")),
);

// Bloqueio no mesmo dia e bloqueio desligado
const almoco = { quietStart: "12:00", quietEnd: "14:00" };
assert.equal(
  iso(dispatchAt(sp("2026-11-10T13:00"), almoco, antes)),
  iso(sp("2026-11-10T11:00")),
);
assert.equal(
  iso(dispatchAt(sp("2026-11-10T15:00"), almoco, antes)),
  iso(sp("2026-11-10T15:00")),
);
const semBloqueio = { quietStart: "00:00", quietEnd: "00:00" };
assert.equal(
  iso(dispatchAt(sp("2026-11-10T03:00"), semBloqueio, antes)),
  iso(sp("2026-11-10T03:00")),
);

// Lembrete 2h antes: aula das 19:00 sai às 17:00; a das 08:00 cairia às 06:00 e vai para a véspera
const s2 = { ...q, reminderHours: 2 };
assert.equal(
  iso(reminderAt(sp("2026-11-10T19:00"), s2, antes)),
  iso(sp("2026-11-10T17:00")),
);
assert.equal(
  iso(reminderAt(sp("2026-11-10T08:00"), s2, antes)),
  iso(sp("2026-11-09T21:00")),
);
assert.deepEqual([1, 2, 12].map(reminderCutoffMin), [30, 60, 60]);

// Datas do pacote no fuso da academia: 23:00 de SP ainda é o mesmo dia; vale até 23:59 de SP
assert.equal(isoDay(new Date("2026-12-08T02:00:00Z")), "2026-12-07");
assert.equal(addDays("2026-12-25", 10), "2027-01-04");
assert.equal(dayEnd("2026-12-07").toISOString(), "2026-12-08T02:59:59.999Z");

// Prazo de 4h, aula às 19:00: às 14:59 ainda dá, às 15:00 em ponto já acabou
const aula = sp("2026-11-10T19:00");
assert.equal(
  cancelNotice(aula, 4, sp("2026-11-10T14:59")),
  "Se não puder vir, cancele sem custo até 10/11 às 15:00.",
);
assert.equal(
  cancelNotice(aula, 4, sp("2026-11-10T15:00")),
  "O prazo para cancelar sem custo acabou em 10/11 às 15:00.",
);

console.log("schedule: ok");
