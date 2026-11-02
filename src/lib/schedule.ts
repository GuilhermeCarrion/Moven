// ponytail fuso fixo -03:00
// vira campo no academy se um dia atender outro fuso
const OFFSET = "-03:00";
const OFFSET_MS = 3 * 3_600_000;
export const HORIZON_DAYS = 30;
export const ATTENDANCE_WINDOW_MIN = 30; // presença: de 30 min antes até 30 min depois da aula

// Índice igual ao weekday da grade (0 = domingo, como o getDay do JS)
export const WEEKDAYS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

// Ocorrencias futuras d cada horário da grade, de hoje até "days" dias à frente
export function upcomingOccurrences<
  S extends { weekday: number; time: string },
>(slots: S[], now = new Date(), days = HORIZON_DAYS) {
  const today = new Date(now.getTime() - OFFSET_MS).toISOString().slice(0, 10); // data de hoje no fuso da academia
  const out: { slot: S; startAt: Date }[] = [];

  for (let i = 0; i <= days; i++) {
    const day = new Date(`${today}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + i);
    const ymd = day.toISOString().slice(0, 10);

    for (const slot of slots) {
      if (slot.weekday !== day.getUTCDay()) continue;
      const startAt = new Date(`${ymd}T${slot.time}:00${OFFSET}`);
      if (startAt > now) out.push({ slot, startAt });
    }
  }
  return out;
}

const TZ = "America/Sao_Paulo";

// Sempre no fuso da academia (o servidor roda em UTC)
export const formatHour = (d: Date) =>
  d.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const formatDayMonth = (d: Date) =>
  d.toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });

// "26/10 às 07:00"
export const formatClassTime = (d: Date) =>
  `${formatDayMonth(d)} às ${formatHour(d)}`;

// Hoje, de meia-noite a meia-noite no fuso da academia
export function dayRange(now = new Date()) {
  const ymd = new Date(now.getTime() - OFFSET_MS).toISOString().slice(0, 10);
  const from = new Date(`${ymd}T00:00:00${OFFSET}`);
  return { from, to: new Date(from.getTime() + 86_400_000) };
}

// Dias de calendário até a data (hoje = 0, amanhã = 1, ontem = -1)
export function daysUntil(d: Date, now = new Date()) {
  const day = (x: Date) => Math.floor((x.getTime() - OFFSET_MS) / 86_400_000);
  return day(d) - day(now);
}

// Mês como "2026-11", no fuso da academia
export const currentMonth = (now = new Date()) =>
  new Date(now.getTime() - OFFSET_MS).toISOString().slice(0, 7);

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

export const monthStart = (month: string) =>
  new Date(`${month}-01T00:00:00${OFFSET}`);

// O dia 15 em UTC: o nome do mês não muda com o fuso de quem lê
const monthDate = (month: string) => new Date(`${month}-15T12:00:00Z`);

// "novembro de 2026"
export const monthLongLabel = (month: string) =>
  monthDate(month).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });

// "Nov"
export const monthShortLabel = (month: string) => {
  const s = monthDate(month)
    .toLocaleDateString("pt-BR", { timeZone: "UTC", month: "short" })
    .replace(".", "");
  return s[0].toUpperCase() + s.slice(1);
};
