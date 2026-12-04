import "dotenv/config";
import cron from "node-cron";
import { processDueJobs } from "./processor";
import { CreditSweepService } from "@/server/services/CreditSweepService";
import { RecurrenceService } from "@/server/services/RecurrenceService";

// Pelo relógio: 10:00, 10:15, 10:30... O Neon dorme com 5 min sem uso, então abaixo disso ele não
// dorme nunca e a cota acaba. Em dia de teste: WORKER_CRON="* * * * *" (a cada minuto)
const SCHEDULE = process.env.WORKER_CRON || "*/15 * * * *";

const creditSweep = new CreditSweepService();
const recurrence = new RecurrenceService();

// Grade + recorrências: idempotente, então rodar de hora em hora só repõe o que faltar
const generate = () =>
  recurrence
    .generateAll()
    .catch((e) => console.error("[worker] erro no gerador: ", e));

// Créditos primeiro: reserva cancelada por falta de crédito não recebe lembrete na mesma rodada
async function round() {
  try {
    await creditSweep.run();
  } catch (e) {
    console.error("[worker] erro na varredura de crédito: ", e);
  }

  try {
    await processDueJobs();
  } catch (err) {
    console.error("[worker] erro na varredura: ", err);
  }
}

cron.schedule(SCHEDULE, round, { noOverlap: true }); // uma rodada só começa depois que a anterior acabou
cron.schedule("0 * * * *", generate, { noOverlap: true });
console.log(`[worker] iniciado (${SCHEDULE}).`);

generate(); // ao subir: um deploy novo já preenche na hora
