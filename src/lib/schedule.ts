// ponytail fuso fixo -03:00
// vira campo no academy se um dia atender outro fuso
const OFFSET = "-03:00";
const OFFSET_MS = 3 * 3_600_000;
export const HORIZON_DAYS = 30;
export const ATTENDANCE_WINDOW_MIN = 30; // presença: de 30 min antes até 30 min depois da aula
const DAY_MIN = 24 * 60;

export type QuietHours = { quietStart: string; quietEnd: string };

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const minOfDay = (d: Date) => {
  const local = new Date(d.getTime() - OFFSET_MS);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};
// O bloqueio pode virar a noite (22:00 a 07:00). Início igual ao fim = nada bloqueado
const inQuiet = (d: Date, q: QuietHours) => {
  const [m, s, e] = [minOfDay(d), toMin(q.quietStart), toMin(q.quietEnd)];
  return s <= e ? m >= s && m < e : m >= s || m < e;
};

// Quando um disparo automático sai: no bloqueio, 1h antes de ele começar. Se isso já passou,
// sai agora; se agora também é bloqueio (ex.: reserva gerada de madrugada), sai quando ele acabar.
export function dispatchAt(target: Date, q: QuietHours, now = new Date()) {
  let at = target;
  if (inQuiet(at, q)) {
    const sinceStart = (minOfDay(at) - toMin(q.quietStart) + DAY_MIN) % DAY_MIN;
    at = new Date(at.getTime() - (sinceStart + 60) * 60_000);
  }
  if (at > now) return at;
  if (!inQuiet(now, q)) return now;
  const untilEnd = (toMin(q.quietEnd) - minOfDay(now) + DAY_MIN) % DAY_MIN;
  return new Date(now.getTime() + untilEnd * 60_000);
}

export type ReminderSettings = QuietHours & { reminderHours: number };

// Quando sai o lembrete de uma aula, pela configuração da academia
export const reminderAt = (
  classAt: Date,
  s: ReminderSettings,
  now = new Date(),
) =>
  dispatchAt(new Date(classAt.getTime() - s.reminderHours * 3_600_000), s, now);

// Lembrete em cima da hora não ajuda: corta faltando 1h, ou metade da antecedência se ela for menor que 2h
export const reminderCutoffMin = (reminderHours: number) =>
  Math.min(60, reminderHours * 30);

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
  d.toLocaleTimeString("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  });
export const formatDayMonth = (d: Date) =>
  d.toLocaleDateString("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
  });

// "26/10 às 07:00"
export const formatClassTime = (d: Date) =>
  `${formatDayMonth(d)} às ${formatHour(d)}`;

// Hoje, de meia-noite a meia-noite no fuso da academia
export function dayRange(now = new Date()) {
  const ymd = new Date(now.getTime() - OFFSET_MS).toISOString().slice(0, 10);
  const from = new Date(`${ymd}T00:00:00${OFFSET}`);
  return { from, to: new Date(from.getTime() + 86_400_000) };
}

// Até quando dá para cancelar sem custo
export const cancelDeadline = (classAt: Date, windowHours: number) =>
  new Date(classAt.getTime() - windowHours * 3_600_000);

// Frase do prazo: variável 3 do template class_reminder
export function cancelNotice(
  classAt: Date,
  windowHours: number,
  now = new Date(),
) {
  const deadline = cancelDeadline(classAt, windowHours);
  const when = formatClassTime(deadline);

  return now < deadline
    ? `Se não puder vir, cancele sem custo até ${when}.`
    : `O prazo para cancelar sem custo acabou em ${when}.`;
}

// Dias de calendário até a data (hoje = 0, amanhã = 1, ontem = -1)
export function daysUntil(d: Date, now = new Date()) {
  const day = (x: Date) => Math.floor((x.getTime() - OFFSET_MS) / 86_400_000);
  return day(d) - day(now);
}

// Dia como "2026-12-07", no fuso da academia
export const isoDay = (d = new Date()) =>
  new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 10);

export function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Pacote: comprado no começo do dia e válido até o fim do dia do vencimento
export const dayStart = (ymd: string) => new Date(`${ymd}T00:00:00${OFFSET}`);
export const dayEnd = (ymd: string) => new Date(`${ymd}T23:59:59.999${OFFSET}`);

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
