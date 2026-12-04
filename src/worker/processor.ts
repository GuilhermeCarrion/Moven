import { dispatchAt } from "@/lib/schedule";
import { JobService } from "@/server/services/JobService";
import { JobType } from "@prisma/client";
import { handlers } from "./handlers";

const jobs = new JobService();

const BATCH = 20; // se o worker cair no meio, no máximo um bloco fica preso (e volta em releaseStuck)

// Envia tudo que já venceu, em blocos, até a fila acabar
export async function processDueJobs() {
  const stuck = await jobs.releaseStuck();
  if (stuck)
    console.warn(`[worker] ${stuck} job(s) presos voltaram para a fila`);

  let due = await jobs.claimDue(BATCH);
  while (due.length) {
    console.log(`[worker] processando ${due.length} job(s)`);
    for (const job of due) await processJob(job);
    due = await jobs.claimDue(BATCH);
  }
}

async function processJob(
  job: Awaited<ReturnType<typeof jobs.claimDue>>[number],
) {
  try {
    // O horário foi calculado ao entrar na fila; atraso ou nova tentativa podem cair no bloqueio.
    // Boas-vindas não espera: a pessoa acabou de se cadastrar
    const now = new Date();
    const at = dispatchAt(now, job.academy, now);
    if (job.type !== JobType.WELCOME && at > now) {
      await jobs.postpone(job.id, at);
      return;
    }

    const result = await handlers[job.type](job);
    await (result === "skipped"
      ? jobs.markSkipped(job.id)
      : jobs.markSent(job.id));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await jobs.markFailed(job, msg);
    console.error(`[worker] job ${job.id} falhou: ${msg}`);
  }
}
