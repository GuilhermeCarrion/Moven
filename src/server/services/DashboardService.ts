import type {
  DashboardData,
  DashboardDispatch,
} from "@/components/dashboard/types";
import { attentionPackages, buildRevenue, EXPIRED_DAYS } from "@/lib/dashboard";
import {
  dayRange,
  formatDayMonth,
  formatHour,
  monthStart,
  shiftMonth,
} from "@/lib/schedule";
import { AppointmentStatus, JobStatus } from "@prisma/client";
import { DashboardRepository } from "../repositories/DashboardRepository";

const repository = new DashboardRepository();

const DAY_MS = 86_400_000;
const LAST_DISPATCHES = 8;
// Três rodadas do worker sem sair = worker parado. Envio que falhou não conta: ele ganha outro horário
const LATE_DISPATCH_MS = 45 * 60_000;

export class DashboardService {
  // financial = false (professor): faturamento e pacotes nem saem do banco
  async get(
    academyId: string,
    month: string,
    financial: boolean,
  ): Promise<DashboardData> {
    const now = new Date();
    const today = dayRange(now);
    const from = monthStart(month);
    const to = monthStart(shiftMonth(month, 1));

    const [classes, total, newThisMonth, dispatches, queued, late, sales, packages] =
      await Promise.all([
        repository.classesBetween(academyId, today.from, today.to),
        repository.countActiveStudents(academyId),
        repository.countNewStudents(academyId, from, to),
        repository.dispatches(academyId, from, to, LAST_DISPATCHES),
        // fila das próximas 24h: mais longe são lembretes de aulas futuras, ainda sem hora de sair
        repository.countQueued(academyId, new Date(now.getTime() + DAY_MS)),
        repository.countQueued(academyId, new Date(now.getTime() - LATE_DISPATCH_MS)),
        financial
          ? repository.sales(academyId, monthStart(shiftMonth(month, -5)), to)
          : [],
        financial
          ? repository.packagesToReview(
              academyId,
              new Date(now.getTime() - (EXPIRED_DAYS + 1) * DAY_MS),
            )
          : [],
      ]);

    return {
      revenue: buildRevenue(sales, month),
      activeStudents: { total, newThisMonth },
      today: classes.map((c) => {
        const start = c.startAt.getTime();
        const end = start + c.durationMin * 60_000;
        return {
          time: formatHour(c.startAt),
          name: c.name,
          professor: c.professor.name.split(" ").slice(0, 2).join(" "),
          booked: c.appointments.length,
          capacity: c.capacity,
          confirmed: c.appointments.filter(
            (a) => a.status === AppointmentStatus.CONFIRMED,
          ).length,
          state: end <= now.getTime() ? "done" : start <= now.getTime() ? "now" : "later",
        };
      }),
      packages: attentionPackages(packages, now),
      dispatches: dispatches.map(
        (d): DashboardDispatch => ({
          // hoje mostra a hora; outro dia, a data
          at:
            d.updatedAt >= today.from
              ? formatHour(d.updatedAt)
              : formatDayMonth(d.updatedAt),
          type: d.type,
          to: (d.payload as { studentName?: string }).studentName ?? "Aluno",
          status: d.status === JobStatus.FAILED ? "FAILED" : "SENT",
          error: d.lastError ?? undefined,
        }),
      ),
      queuedDispatches: queued,
      lateDispatches: late,
    };
  }
}
