// Step 5 (gap assessment) and step 6 (roadmap). The evidence on file
// proposes a status (services/evidence.ts); the reviewer confirms it here,
// with the questionnaire answers and the client interview as further
// sources. A company user may assess an obligation too (decided 12 Dec
// 2026): that is a self-assessment, flagged `selfAssessed` until a reviewer
// assesses it, and an open point that blocks approving a deliverable.
// The engine rules:
//   - an obligation is marked compliant only with a recorded rationale;
//   - every gap or partial obligation has exactly one roadmap action.

import type { Tx } from "@/lib/tenant";
import type { ObligationStatus, SystemObligation } from "@/generated/prisma/client";
import type { ContentBundle, ObligationDef } from "@/lib/content/types";
import { audit, type Actor } from "./audit";
import { ValidationError } from "./classification";
import { refreshDocuments } from "@/lib/documents/freshness";

export const ASSESSABLE: ObligationStatus[] = ["COMPLIANT", "PARTIAL", "GAP"];

export async function assessObligation(
  tx: Tx,
  actor: Actor,
  obligation: SystemObligation,
  status: ObligationStatus,
  rationale: string,
  bundle: ContentBundle,
  { selfAssessment = false }: { selfAssessment?: boolean } = {},
) {
  if (!ASSESSABLE.includes(status)) throw new ValidationError("Choose compliant, partial or gap.");
  if (!obligation.active) throw new ValidationError("This obligation no longer applies.");
  const reason = rationale.trim();
  if (status === "COMPLIANT" && reason.length < 20) {
    throw new ValidationError("Record why the obligation is met (at least a sentence): the evidence you relied on, or why none is needed.");
  }

  const updated = await tx.systemObligation.update({
    where: { id: obligation.id },
    data: {
      status,
      statusRationale: reason || null,
      assessedById: actor.userId,
      assessedAt: new Date(),
      selfAssessed: selfAssessment,
      needsReassessment: false,
    },
  });
  await audit(tx, actor, {
    entityType: "SystemObligation",
    entityId: obligation.id,
    action: selfAssessment ? "obligation.selfAssessed" : "obligation.assessed",
    before: { status: obligation.status, rationale: obligation.statusRationale, selfAssessed: obligation.selfAssessed },
    after: { status, rationale: reason, selfAssessed: selfAssessment },
  });

  const def = bundle.obligations.find((o) => o.key === obligation.obligationKey);
  if (status === "COMPLIANT") {
    // An open action nobody has asked for help with is no longer needed; one
    // already under way is closed by this assessment. (From Stage 2, closing
    // an action will require completion evidence instead.)
    await tx.action.deleteMany({ where: { systemObligationId: obligation.id, status: "OPEN", enquiryId: null } });
    await tx.action.updateMany({ where: { systemObligationId: obligation.id }, data: { status: "DONE" } });
  } else if (def) {
    await ensureAction(tx, updated, obligation.clientId, def);
  }
  await refreshDocuments(tx, actor, obligation.clientId, selfAssessment ? "obligation self-assessed" : "obligation assessed");
  return updated;
}

async function ensureAction(tx: Tx, so: SystemObligation, clientId: string, def: ObligationDef) {
  const phase = phaseFor(so.appliesFrom, def.action.effort);
  await tx.action.upsert({
    where: { systemObligationId: so.id },
    create: {
      organizationId: so.organizationId,
      clientId,
      systemObligationId: so.id,
      title: def.action.title,
      type: def.action.type,
      effort: def.action.effort,
      phase,
      ownerName: so.ownerName,
    },
    update: { phase },
  });
  // Reassessed from compliant back to partial or gap: the work is open again.
  await tx.action.updateMany({ where: { systemObligationId: so.id, status: "DONE" }, data: { status: "OPEN" } });
}

/**
 * Phase 1 — already applies or applies within 6 months.
 * Phase 2 — applies within 18 months, or later but a small (S) piece of work.
 * Phase 3 — everything else.
 */
export function phaseFor(appliesFrom: Date | null, effort: string, now = new Date()): number {
  if (!appliesFrom) return 2;
  const months = (appliesFrom.getTime() - now.getTime()) / (30 * 24 * 3600 * 1000);
  if (months <= 6) return 1;
  if (months <= 18 || effort === "S") return 2;
  return 3;
}

/**
 * Readiness = share of active obligations that are met (partial counts half;
 * not yet assessed counts as not met). Null until anything has been assessed,
 * so an unassessed system does not read as "0% ready".
 */
export function readiness(obligations: Pick<SystemObligation, "status" | "active">[]): number | null {
  const active = obligations.filter((o) => o.active);
  if (!active.some((o) => o.status !== "NOT_ASSESSED")) return null;
  const score = active.reduce((s, o) => s + (o.status === "COMPLIANT" ? 1 : o.status === "PARTIAL" ? 0.5 : 0), 0);
  return Math.round((score / active.length) * 100);
}

type UrgentInput = {
  id: string;
  dueDate: Date | null;
  phase: number;
  systemObligation: { appliesFrom: Date | null; contentVersion: string; obligationKey: string };
};

/**
 * Open actions that need attention now: overdue, due within 30 days, or whose
 * obligation applies within six months (phase 1). Soonest first.
 */
export function urgentActions<A extends UrgentInput>(
  actions: A[],
  bundles: Map<string, ContentBundle>,
  { now = new Date(), limit = 6 }: { now?: Date; limit?: number } = {},
) {
  const t = now.getTime();
  const DAY = 24 * 3600 * 1000;
  return actions
    .map((a) => {
      const due = a.dueDate?.getTime() ?? null;
      const applies = a.systemObligation.appliesFrom?.getTime() ?? null;
      const overdue = due !== null && due < t;
      const isUrgent = overdue || (due !== null && due - t < 30 * DAY) || a.phase === 1;
      const def = bundles.get(a.systemObligation.contentVersion)?.obligations.find((d) => d.key === a.systemObligation.obligationKey);
      return { a, due, applies, overdue, isUrgent, article: def?.article ?? a.systemObligation.obligationKey };
    })
    .filter((x) => x.isUrgent)
    .sort((x, y) => (x.due ?? x.applies ?? Infinity) - (y.due ?? y.applies ?? Infinity))
    .slice(0, limit);
}
