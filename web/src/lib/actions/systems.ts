"use server";

import { getCtx, type Ctx } from "@/lib/session";
import type { Tx } from "@/lib/tenant";
import { withTenant } from "@/lib/tenant";
import { assertReviewer, canReview, requireClient, requireSystem } from "@/lib/authz";
import { getCurrentContent, getContentVersion } from "@/lib/content/current";
import { audit } from "@/lib/services/audit";
import {
  ValidationError,
  confirmClassification,
  overrideClassification,
  submitClassification,
  type RiskClass,
} from "@/lib/services/classification";
import { createSystem, updateSystem, type SaveOptions, type SystemInput } from "@/lib/services/inventory";
import { missingFields, missingSentence } from "@/lib/inventory-completeness";
import { unknownFactValues } from "@/lib/content/facts";
import { dispatchAfterCommit } from "@/lib/notify-dispatch";
import { assessObligation } from "@/lib/services/assessment";
import { refreshDocuments } from "@/lib/documents/freshness";
import type { Autonomy, ObligationStatus, Stage, SystemOrigin, UseType, VendorDocStatus } from "@/generated/prisma/enums";
import { actor, parseAnswers, run, str, strOrNull } from "./run";
import { USED_BY_LABEL } from "@/lib/labels";

function systemInput(form: FormData): SystemInput {
  // Empty stays empty (a record saved as incomplete); anything else must be an allowed value.
  const oneOf = <T extends string>(key: string, allowed: readonly T[]): T | null => {
    const v = str(form, key) as T;
    if (!v) return null;
    if (!allowed.includes(v)) throw new ValidationError(`Choose a value for "${key}".`);
    return v;
  };
  return {
    name: str(form, "name"),
    purpose: str(form, "purpose"),
    description: strOrNull(form, "description"),
    ownerName: str(form, "ownerName"),
    ownerRole: strOrNull(form, "ownerRole"),
    origin: oneOf<SystemOrigin>("origin", ["BUILT", "BOUGHT", "EMBEDDED"]),
    supplier: strOrNull(form, "supplier"),
    dataCategories: str(form, "dataCategories")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    deploymentContext: str(form, "deploymentContext"),
    useType: oneOf<UseType>("useType", ["PRODUCT", "INTERNAL", "HYBRID"]),
    autonomy: oneOf<Autonomy>("autonomy", ["ADVISORY", "PARTIAL", "FULL"]),
    stage: oneOf<Stage>("stage", ["PLANNED", "PILOT", "PRODUCTION", "RETIRED"]),
    affectedPersons: strOrNull(form, "affectedPersons"),
    areas: list(form, "areas"),
    affectedGroups: list(form, "affectedGroups"),
    capabilities: list(form, "capabilities"),
    capabilitiesOther: list(form, "capabilities").includes("other") ? strOrNull(form, "capabilitiesOther") : null,
    usedBy: list(form, "usedBy").filter((v) => v in USED_BY_LABEL),
    usedByOther: list(form, "usedBy").includes("other") ? strOrNull(form, "usedByOther") : null,
    affectedOther: list(form, "affectedGroups").includes("other") ? strOrNull(form, "affectedOther") : null,
    productUrl: strOrNull(form, "productUrl"),
  };
}

function list(form: FormData, key: string): string[] {
  return [...new Set(form.getAll(key).filter((v): v is string => typeof v === "string" && v.length > 0))];
}

/** The tick boxes must be options of the current content library. */
async function assertFacts(tx: Parameters<typeof getCurrentContent>[0], input: SystemInput) {
  const bad = unknownFactValues((await getCurrentContent(tx)).classification, input);
  if (bad.length) throw new ValidationError("Some ticked options are no longer offered. Reload the page and try again.");
}

/** "Save as incomplete" sends intent=incomplete: only the name is required. */
function saveOptions(form: FormData): SaveOptions {
  return { incomplete: str(form, "intent") === "incomplete", copiedFrom: strOrNull(form, "copiedFrom") ?? undefined };
}

export async function createSystemAction(clientId: string, form: FormData) {
  const ctx = await getCtx();
  const opts = saveOptions(form);
  await run(`/clients/${clientId}/systems/new${opts.copiedFrom ? `?from=${encodeURIComponent(opts.copiedFrom)}` : ""}`, async () => {
    const input = systemInput(form);
    const system = await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      // A copy names a system of the same client (checked, so no other tenant's id lands in the audit trail).
      if (opts.copiedFrom) await requireSystem(tx, ctx, clientId, opts.copiedFrom);
      await assertFacts(tx, input);
      return createSystem(tx, actor(ctx), client, input, opts);
    });
    const missing = missingFields(system);
    if (missing.length) {
      return { to: `/clients/${clientId}/inventory`, notice: `${system.name} saved as incomplete. Still missing: ${missingSentence(missing)}.` };
    }
    return { to: `/clients/${clientId}/systems/${system.id}/classify`, notice: `${system.name} added. Next, classify it.` };
  });
}

export async function updateSystemAction(clientId: string, systemId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/${systemId}/edit`, async () => {
    const input = systemInput(form);
    const updated = await withTenant(ctx, async (tx) => {
      const { system } = await requireSystem(tx, ctx, clientId, systemId);
      await assertFacts(tx, input);
      return updateSystem(tx, actor(ctx), system, input, saveOptions(form));
    });
    const missing = missingFields(updated);
    return {
      to: `/clients/${clientId}/systems/${systemId}`,
      notice: missing.length
        ? `Saved as incomplete. Still missing: ${missingSentence(missing)}.`
        : updated.classificationStale
          ? "Saved. The change reopens the classification."
          : "Saved.",
    };
  });
}

export async function submitClassificationAction(clientId: string, systemId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/${systemId}/classify`, async () => {
    const answers = parseAnswers(form);
    await withTenant(ctx, async (tx) => {
      const { system } = await requireSystem(tx, ctx, clientId, systemId);
      await submitClassification(tx, actor(ctx), system, answers, await getCurrentContent(tx));
    });
    return { to: `/clients/${clientId}/systems/${systemId}`, notice: "Classification saved. Obligations updated." };
  });
}

export async function confirmClassificationAction(clientId: string, systemId: string) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/${systemId}`, async () => {
    assertReviewer(ctx);
    await withTenant(ctx, async (tx) => {
      await requireSystem(tx, ctx, clientId, systemId);
      const current = await tx.classification.findFirstOrThrow({ where: { systemId, isCurrent: true } });
      if (current.status !== "PRELIMINARY") throw new ValidationError("This classification has already been reviewed.");
      await confirmClassification(tx, actor(ctx), current);
    });
    await dispatchAfterCommit(ctx);
    return { notice: "Classification confirmed. The client has been notified." };
  });
}

export async function overrideClassificationAction(clientId: string, systemId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/${systemId}`, async () => {
    assertReviewer(ctx);
    await withTenant(ctx, async (tx) => {
      const { system } = await requireSystem(tx, ctx, clientId, systemId);
      const current = await tx.classification.findFirstOrThrow({ where: { systemId, isCurrent: true } });
      // Rules and obligations of the version the classification was built on.
      const bundle = await getContentVersion(tx, current.contentVersion);
      await overrideClassification(
        tx,
        actor(ctx),
        system,
        current,
        {
          riskClass: str(form, "riskClass") as RiskClass,
          roles: form.getAll("roles").filter((r): r is string => typeof r === "string"),
          highRiskBasis: form.getAll("highRiskBasis").filter((r): r is string => typeof r === "string"),
          reason: str(form, "reason"),
        },
        bundle,
      );
    });
    await dispatchAfterCommit(ctx);
    return { notice: "Override recorded. Obligations updated. The client has been notified." };
  });
}

export async function setVendorDocumentStatus(clientId: string, systemId: string, docId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/${systemId}`, async () => {
    const status = str(form, "status") as VendorDocStatus;
    if (!["TO_REQUEST", "REQUESTED", "RECEIVED", "NOT_AVAILABLE"].includes(status)) throw new ValidationError("Choose a status.");
    await withTenant(ctx, async (tx) => {
      await requireSystem(tx, ctx, clientId, systemId);
      const doc = await tx.vendorDocument.findFirstOrThrow({ where: { id: docId, systemId } });
      await tx.vendorDocument.update({ where: { id: doc.id }, data: { status } });
      await audit(tx, actor(ctx), {
        entityType: "VendorDocument",
        entityId: doc.id,
        action: "vendorDocument.status",
        before: { status: doc.status },
        after: { status },
      });
      await refreshDocuments(tx, actor(ctx), clientId, "vendor document status changed");
    });
  });
}

export async function assessObligationAction(clientId: string, systemId: string, obligationId: string, form: FormData) {
  const ctx = await getCtx();
  const back = `/clients/${clientId}/systems/${systemId}/obligations/${obligationId}`;
  await run(back, async () => {
    // A company user's assessment is a self-assessment: saved and used for the
    // roadmap and the self-assessment PDF, confirmed later by a reviewer.
    const selfAssessment = !canReview(ctx);
    await withTenant(ctx, async (tx) => {
      const so = await findObligation(tx, ctx, clientId, systemId, obligationId);
      const bundle = await getContentVersion(tx, so.contentVersion);
      await assessObligation(tx, actor(ctx), so, str(form, "status") as ObligationStatus, str(form, "rationale"), bundle, { selfAssessment });
    });
    return { notice: selfAssessment ? "Self-assessment saved. Your reviewer will confirm it." : "Assessment saved." };
  });
}

export async function setObligationOwner(clientId: string, systemId: string, obligationId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/${systemId}/obligations/${obligationId}`, async () => {
    const ownerName = strOrNull(form, "ownerName");
    await withTenant(ctx, async (tx) => {
      const so = await findObligation(tx, ctx, clientId, systemId, obligationId);
      await tx.systemObligation.update({ where: { id: so.id }, data: { ownerName } });
      await tx.action.updateMany({ where: { systemObligationId: so.id, ownerName: so.ownerName }, data: { ownerName } });
      await audit(tx, actor(ctx), {
        entityType: "SystemObligation",
        entityId: so.id,
        action: "obligation.owner",
        before: { ownerName: so.ownerName },
        after: { ownerName },
      });
      await refreshDocuments(tx, actor(ctx), clientId, "obligation owner changed");
    });
    return { notice: "Owner saved." };
  });
}

/** "company" in place of a system id addresses a company-level obligation (e.g. AI literacy). */
async function findObligation(tx: Tx, ctx: Ctx, clientId: string, systemId: string, obligationId: string) {
  if (systemId === "company") {
    const client = await requireClient(tx, ctx, clientId);
    return tx.systemObligation.findFirstOrThrow({ where: { id: obligationId, clientId: client.id, systemId: null } });
  }
  await requireSystem(tx, ctx, clientId, systemId);
  return tx.systemObligation.findFirstOrThrow({ where: { id: obligationId, systemId } });
}
