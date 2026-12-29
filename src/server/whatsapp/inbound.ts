import { cancelDeadline, cancelNotice, formatClassTime } from "@/lib/schedule";
import { whatsapp } from ".";
import { AcademyReposistory } from "../repositories/AcademyRepository";
import { AppointmentRepository } from "../repositories/AppointmentRepository";
import {
  phoneVariants,
  StudentRepository,
} from "../repositories/StudentRepository";
import { AppointmentService } from "../services/AppointmentService";
import { InboxService } from "../services/InboxService";
import { InboundMessage, ReplyButton } from "./types";

const appointmentService = new AppointmentService();
const academyRepo = new AcademyReposistory();
const studentRepo = new StudentRepository();
const appointmentRepo = new AppointmentRepository();
const inbox = new InboxService();

// Valor de cada notificação da Meta
export type WebhookValue = {
  metadata: { phone_number_id: string };
  contacts?: { wa_id: string; profile?: { name?: string } }[];
  messages?: InboundMessage[];
  statuses?: {
    id: string;
    status: string;
    errors?: {
      code: number;
      title?: string;
      error_data?: { details?: string };
    }[];
  }[];
};

type Action = "confirm" | "cancel" | "cancel-late";
type Reply = { text: string; buttons?: ReplyButton[]; studentId?: string };

const USE_BUTTONS =
  "Para confirmar ou cancelar uma aula, use os botões do lembrete dela ou o portal do aluno.";
const FAILED =
  "Não consegui concluir agora. Tente pelo portal do aluno ou fale com a academia.";

export async function handleWebhookValue(value: WebhookValue) {
  const academy = await academyRepo.findByPhoneNumberId(
    value.metadata.phone_number_id,
  );

  // numero que não pertence a nenhuma academia
  if (!academy) {
    console.warn(
      "[webhook] phone_number_id sem academia: ",
      value.metadata.phone_number_id,
    );
    return;
  }

  // vista / lida / falhou das mensagens enviadas pela academia
  for (const s of value.statuses ?? []) {
    // Aceita no envio e recusada depois (cobrança, número sem WhatsApp...): o motivo só vem aqui
    for (const e of s.errors ?? [])
      console.error(
        `[webhook] entrega falhou (${s.id}): ${e.code} ${e.title ?? ""} ${e.error_data?.details ?? ""}`,
      );
    await inbox.recordStatus(s.id, s.status);
  }

  for (const msg of value.messages ?? []) {
    const phone = msg.from.replace(/^55/, "");
    const student = await studentRepo.findByPhone(phone, academy.id);
    const isNew = await inbox.recordInbound(academy.id, msg, {
      name: value.contacts?.find((c) => c.wa_id === msg.from)?.profile?.name,
      studentId: student?.id,
    });

    // Repetido, já tratado antes não confirma/cancela dnv
    if (!isNew) continue;
    const reply = await replyFor(msg, phone, academy.id, student?.id);
    if (reply) await send(msg.from, academy.id, reply);
  }
}

// O que responder. Só botão mexe em aula: texto digitado pode ser parte de uma conversa com a recepção
async function replyFor(
  msg: InboundMessage,
  phone: string,
  academyId: string,
  studentId?: string,
): Promise<Reply | null> {
  const tapped = msg.button?.payload ?? msg.interactive?.button_reply?.id;

  if (tapped === undefined) {
    const typed = msg.text?.body.trim().toLowerCase() ?? "";
    return studentId && ["confirmar", "cancelar"].includes(typed)
      ? { text: USE_BUTTONS, studentId }
      : null;
  }

  // "cancel:<reserva>", montado em worker/handlers.ts e em askLateCancel
  const [, action, id] =
    tapped.match(/^(confirm|cancel|cancel-late):(.+)$/) ?? [];
  if (!id) return { text: USE_BUTTONS, studentId }; // lembrete antigo, sem a reserva no botão

  try {
    const appt = await findCurrent(id, academyId);
    if (!appt || !phoneVariants(phone).includes(appt.student.phone))
      return { text: USE_BUTTONS, studentId };
    return {
      studentId: appt.studentId,
      ...(await act(action as Action, appt)),
    };
  } catch (e) {
    console.error("[webhook] erro ao tratar o botão:", e);
    return { text: FAILED, studentId };
  }
}

type Appt = NonNullable<
  Awaited<ReturnType<AppointmentRepository["findById"]>>
>;
const isActive = (a: Appt) => a.status === "BOOKED" || a.status === "CONFIRMED";

// A reserva do botão ou, se ela caiu e a aluna reservou a mesma aula de novo, a atual
async function findCurrent(id: string, academyId: string) {
  const appt = await appointmentRepo.findById(id, academyId);
  if (!appt || isActive(appt)) return appt;

  const again = await appointmentRepo.findActiveDuplicate(
    appt.studentId,
    appt.classSessionId,
  );
  return again ? await appointmentRepo.findById(again.id, academyId) : appt;
}

// Faz o que o botão pede. A resposta sempre diz de qual aula se trata
async function act(action: Action, appt: Appt): Promise<Reply> {
  const { startAt } = appt.classSession;
  const windowHours = appt.academy.cancelWindowHours;
  const when = formatClassTime(startAt);
  const now = new Date();
  const late = now >= cancelDeadline(startAt, windowHours);

  // O botão continua na conversa: pode ser tocado dias depois
  if (startAt <= now)
    return {
      text: `A aula de ${when} já começou, então não dá mais para confirmar ou cancelar por aqui.`,
    };
  if (!isActive(appt))
    return {
      text: `Sua reserva na aula de ${when} já não está ativa. Para voltar, reserve de novo pelo portal do aluno.`,
    };

  const actor = {
    type: "STUDENT" as const,
    id: appt.studentId,
    note: "via WhatsApp",
  };

  if (action === "confirm") {
    const already = appt.status === "CONFIRMED";
    if (!already)
      await appointmentService.confirm(appt.id, appt.academyId, actor);
    const notice = late ? "Até lá!" : cancelNotice(startAt, windowHours, now);
    return {
      text: already
        ? `Sua presença na aula de ${when} já está confirmada. ${notice}`
        : `Presença confirmada na aula de ${when}! ${notice}`,
    };
  }

  if (action === "cancel" && late) return askLateCancel(appt);

  const { creditUsed } = await appointmentService.cancel(
    appt.id,
    appt.academyId,
    actor,
  );
  return {
    text:
      `Sua reserva na aula de ${when} foi cancelada.` +
      (creditUsed ? " O crédito desta aula foi usado." : ""),
  };
}

// Fora do prazo custa um crédito: só cancela no segundo toque
function askLateCancel(appt: Appt): Reply {
  const { startAt } = appt.classSession;
  const deadline = cancelDeadline(startAt, appt.academy.cancelWindowHours);
  return {
    text: `O prazo para cancelar sem custo a aula de ${formatClassTime(startAt)} acabou em ${formatClassTime(deadline)}. Se cancelar agora, o crédito dela será usado. Quer cancelar mesmo assim?`,
    buttons: [
      { id: `cancel-late:${appt.id}`, title: "Cancelar mesmo assim" },
      { id: `confirm:${appt.id}`, title: "Manter minha aula" },
    ],
  };
}

async function send(to: string, academyId: string, reply: Reply) {
  const sent = reply.buttons
    ? await whatsapp.sendButtons(to, reply.text, reply.buttons)
    : await whatsapp.sendText(to, reply.text);
  await inbox.recordOutbound(academyId, sent, {
    type: "text",
    text: reply.text,
    studentId: reply.studentId,
  });
}
