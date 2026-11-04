import assert from "node:assert";
import type { ClassHistory, HistoryEvent } from "@/hooks/useStudentHistory";
import { calDot, CALENDAR_LEGEND, HOLLOW, scheduleGaps } from "./myClasses";

const ev = (type: HistoryEvent["type"]): HistoryEvent => ({
  type,
  actorType: "STUDENT",
  creditRefunded: null,
  note: null,
  createdAt: "2026-11-01T12:00:00.000Z",
});
const cls = (
  events: HistoryEvent["type"][],
  status?: "BOOKED" | "CONFIRMED",
): ClassHistory => ({
  classSessionId: "c1",
  className: "Bungee",
  startAt: "2026-11-10T11:00:00.000Z",
  activeAppointment: status
    ? { id: "a1", status, confirmationSentAt: null }
    : null,
  events: events.map(ev),
});

// Cada situação tem o seu ponto, e ele está na legenda
const dots = {
  reservada: calDot(cls(["BOOKED"], "BOOKED"), true),
  confirmada: calDot(cls(["BOOKED", "CONFIRMED"], "CONFIRMED"), true),
  jaFoi: calDot(cls(["BOOKED", "PRESENT"]), false),
  faltou: calDot(cls(["BOOKED", "ABSENT"]), false),
  cancelada: calDot(cls(["BOOKED", "CANCELLED"]), false),
};
assert.equal(new Set(Object.values(dots)).size, 5);
const inLegend = CALENDAR_LEGEND.map(([dot]) => dot);
for (const dot of Object.values(dots)) assert.ok(inLegend.includes(dot));
assert.ok(!inLegend.includes(HOLLOW)); // o da agenda fixa só entra para quem tem agenda fixa

// Agrupamentos que precisam ter o mesmo ponto
assert.equal(calDot(cls(["BOOKED"]), false), dots.jaFoi); // aula passada sem presença marcada
assert.equal(calDot(cls([]), false), dots.jaFoi); // reserva sem evento gravado
assert.equal(calDot(cls(["BOOKED", "NO_SHOW"]), false), dots.faltou);
assert.equal(calDot(cls(["BOOKED", "RESCHEDULED"]), false), dots.cancelada);
// Cancelou e reservou de novo: vale o último
assert.equal(calDot(cls(["BOOKED", "CANCELLED", "BOOKED"]), false), dots.jaFoi);

// Agenda fixa: só é falha a data sem nenhum registro
const at = (iso: string) => ({ startAt: new Date(iso) });
const gaps = scheduleGaps(
  [
    at("2026-11-10T11:00:00.000Z"), // reservada
    at("2026-11-17T11:00:00.000Z"), // cancelada
    at("2026-11-24T11:00:00.000Z"), // sem crédito: nenhum registro
  ],
  [{ startAt: "2026-11-10T11:00:00.000Z" }, { startAt: "2026-11-17T11:00:00.000Z" }],
);
assert.deepEqual(gaps, [at("2026-11-24T11:00:00.000Z")]);
assert.equal(scheduleGaps([at("2026-11-10T11:00:00.000Z")], []).length, 1);

console.log("myClasses ok");
