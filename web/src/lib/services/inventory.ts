// Step 1: the AI inventory, a living register. Changing what a system is,
// who supplies it, what it is for or where it runs reopens its
// classification and flags its assessed obligations for review (spec §4).
// Any change to what a PDF deliverable prints marks that PDF outdated
// (refreshDocuments, src/lib/documents/freshness.ts).

import type { Tx } from "@/lib/tenant";
import type { AiSystem, Autonomy, Client, Prisma, Stage, SystemOrigin, UseType } from "@/generated/prisma/client";
import { allQuestions, evaluate, missingAnswers, pruneAnswers } from "@/lib/content/engine";
import type { Answers, ContentBundle, Firing, Questionnaire } from "@/lib/content/types";
import { audit, type Actor } from "./audit";
import { ValidationError } from "./classification";
import { refreshDocuments } from "@/lib/documents/freshness";
import { missingFields } from "@/lib/inventory-completeness";

export type SystemInput = {
  name: string;
  purpose: string;
  description: string | null;
  ownerName: string;
  ownerRole: string | null;
  /** Null only in a record saved as incomplete. */
  origin: SystemOrigin | null;
  supplier: string | null;
  dataCategories: string[];
  deploymentContext: string;
  useType: UseType | null;
  autonomy: Autonomy | null;
  stage: Stage | null;
  affectedPersons: string | null;
  /** Structured facts for the classification (ids of the content library's fact questions). */
  areas: string[];
  affectedGroups: string[];
  capabilities: string[];
  /** Description when "other" is ticked in capabilities. */
  capabilitiesOther: string | null;
  /** Descriptive (no rule reads them): who uses it, "someone else" affected, product link. */
  usedBy: string[];
  usedByOther: string | null;
  affectedOther: string | null;
  productUrl: string | null;
};

/** Edits to these fields change what the system legally is. */
const RECLASSIFY_FIELDS = [
  "purpose", "origin", "supplier", "deploymentContext", "useType", "autonomy", "affectedPersons",
  "stage", "areas", "affectedGroups", "affectedOther", "capabilities", "capabilitiesOther",
] as const;

/** How a record is saved: complete (the default) or as incomplete, to be finished later. */
export type SaveOptions = {
  incomplete?: boolean;
  copiedFrom?: string;
  /** File name of a spreadsheet import (audit trail). */
  importedFrom?: string;
  /** A bulk import refreshes the documents once, after the last system. */
  skipRefresh?: boolean;
};

/** What every record needs, complete or not. */
function assertBasics(input: SystemInput) {
  if (!input.name) throw new ValidationError("Give the system a name.");
  if (input.productUrl && !/^https?:\/\/\S+$/i.test(input.productUrl)) throw new ValidationError("The product link must start with https://.");
}

export function assertSystemInput(input: SystemInput) {
  assertBasics(input);
  if (!input.purpose) throw new ValidationError("Describe the system's purpose.");
  if (!input.ownerName) throw new ValidationError("Name the accountable owner.");
  if (!input.deploymentContext) throw new ValidationError("Say where the system is deployed.");
  if (!input.origin) throw new ValidationError("Choose where the system comes from (origin).");
  if (!input.useType) throw new ValidationError("Choose how the system is used.");
  if (!input.autonomy) throw new ValidationError("Choose the system's autonomy.");
  if (!input.stage) throw new ValidationError("Choose the system's stage.");
  if (input.origin !== "BUILT" && !input.supplier) throw new ValidationError("Name the supplier of a bought or embedded system.");
  if (!input.areas.length) throw new ValidationError("Tick at least one area of use.");
  if (input.capabilities.includes("other") && !input.capabilitiesOther) {
    throw new ValidationError("Describe what else the system does.");
  }
  if (input.affectedGroups.includes("other") && !input.affectedOther) throw new ValidationError("Describe who else is affected.");
  if (input.usedBy.includes("other") && !input.usedByOther) throw new ValidationError("Describe who else uses the system.");
}

export async function createSystem(tx: Tx, actor: Actor, client: Client, input: SystemInput, opts: SaveOptions = {}) {
  if (opts.incomplete) assertBasics(input);
  else assertSystemInput(input);
  if (!aiActApplies(client)) {
    throw new ValidationError("Complete the applicability check first: the inventory opens once the AI Act applies.");
  }
  const system = await tx.aiSystem.create({
    data: { ...input, organizationId: client.organizationId, clientId: client.id },
  });
  await audit(tx, actor, {
    entityType: "AiSystem",
    entityId: system.id,
    action: "system.created",
    after: { ...input, savedIncomplete: missingFields(input).length ? true : undefined, copiedFrom: opts.copiedFrom, importedFrom: opts.importedFrom },
  });
  if (!opts.skipRefresh) await refreshDocuments(tx, actor, client.id, "AI system added");
  return system;
}

export async function updateSystem(tx: Tx, actor: Actor, system: AiSystem, input: SystemInput, opts: SaveOptions = {}) {
  const hasClassification = (await tx.classification.count({ where: { systemId: system.id } })) > 0;
  // A classified system's record stays complete: the classification rests on it.
  if (opts.incomplete && hasClassification) {
    throw new ValidationError("This system is already classified, so its record must stay complete. Fill in every required field.");
  }
  if (opts.incomplete) assertBasics(input);
  else assertSystemInput(input);
  const changed = RECLASSIFY_FIELDS.filter((f) => JSON.stringify(system[f]) !== JSON.stringify(input[f]));
  const reopen = changed.length > 0 && hasClassification;

  const updated = await tx.aiSystem.update({
    where: { id: system.id },
    data: { ...input, classificationStale: system.classificationStale || reopen },
  });
  if (reopen) {
    await tx.systemObligation.updateMany({
      where: { systemId: system.id, active: true, status: { not: "NOT_ASSESSED" } },
      data: { needsReassessment: true },
    });
  }
  await audit(tx, actor, {
    entityType: "AiSystem",
    entityId: system.id,
    action: reopen ? "system.updated.reclassify" : "system.updated",
    before: pick(system, Object.keys(input) as (keyof SystemInput)[]),
    after: { ...input, reopenedBecause: reopen ? changed : undefined },
  });
  await refreshDocuments(tx, actor, system.clientId, "AI system edited");
  return updated;
}

function pick<T extends object, K extends keyof T>(o: T, keys: K[]) {
  return Object.fromEntries(keys.map((k) => [k, o[k]]));
}

// ── Applicability check ──────────────────────────────────────────────────

export type Finding = {
  regulation: string;
  name: string;
  applies: "yes" | "likely" | "no";
  provision: string;
  summary: string;
  coveredInThisVersion: boolean;
  /** Not covered by Actum, but SenecAI offers consulting on it: the result offers a consultation request. */
  servicesAvailable?: boolean;
};

export function aiActApplies(client: Pick<Client, "applicability">): boolean {
  const findings = (client.applicability as { findings?: Finding[] } | null)?.findings ?? [];
  return findings.some((f) => f.regulation === "AI_ACT" && f.applies === "yes");
}

/**
 * Stored on the client: `findings` lists every law checked so far (the AI Act
 * from the applicability check, the others from the optional other-laws
 * check), `reasoning` is the AI Act check's, and the other-laws check keeps its
 * own part so that re-running one check leaves the other's result in place.
 */
export type ApplicabilityResult = {
  findings: Finding[];
  reasoning: Firing[];
  otherFindings?: Finding[];
  otherReasoning?: Firing[];
  otherLawsAt?: string;
  otherLawsContentVersion?: string;
};

export function applicabilityResult(client: Pick<Client, "applicability">): ApplicabilityResult | null {
  return (client.applicability as ApplicabilityResult | null) ?? null;
}

/** Answers of the given questionnaire's questions, from the company profile. */
function profileAnswersOf(profile: Answers, q: Questionnaire | undefined): Answers {
  const ids = new Set(q ? allQuestions(q).map((x) => x.id) : []);
  return Object.fromEntries(Object.entries(profile).filter(([k]) => ids.has(k)));
}

export async function runApplicability(tx: Tx, actor: Actor, client: Client, raw: Answers, bundle: ContentBundle) {
  const answers = pruneAnswers(bundle.applicability, raw);
  const { outputs, reasoning } = evaluate(bundle.applicability, answers);
  const prev = applicabilityResult(client);
  const own = outputs.findings as Finding[];
  const ownIds = new Set(own.map((f) => f.regulation));
  // The other-laws result stays; findings of older versions, where the
  // applicability check also covered other laws, stay until that check runs.
  const kept = prev?.otherFindings ?? (prev?.findings ?? []).filter((f) => !ownIds.has(f.regulation));
  const result: ApplicabilityResult = { ...prev, findings: [...own, ...kept], reasoning };
  const applicability = result as unknown as Prisma.InputJsonObject;
  const profile = { ...profileAnswersOf((client.profile as Answers | null) ?? {}, bundle.otherLaws), ...answers };
  const updated = await tx.client.update({
    where: { id: client.id },
    data: {
      profile,
      applicability,
      applicabilityContentVersion: bundle.version,
      applicabilityAt: new Date(),
    },
  });
  await audit(tx, actor, {
    entityType: "Client",
    entityId: client.id,
    action: "applicability.run",
    before: client.applicability ?? undefined,
    after: applicability,
  });
  await refreshDocuments(tx, actor, client.id, "applicability check re-run");
  return updated;
}

/** The optional check of other EU laws (draft 9): reads the company answers, keeps the AI Act result. */
export async function runOtherLaws(tx: Tx, actor: Actor, client: Client, raw: Answers, bundle: ContentBundle) {
  if (!bundle.otherLaws) throw new ValidationError("This content version has no check of other laws.");
  const prev = applicabilityResult(client);
  if (!prev) throw new ValidationError("Fill in the company information first.");
  const profile = (client.profile as Answers | null) ?? {};
  const answers = pruneAnswers(bundle.otherLaws, raw);
  const missing = missingAnswers(bundle.otherLaws, answers);
  if (missing.length) throw new ValidationError(`Answer every question first (${missing.length} left).`);
  const { outputs, reasoning } = evaluate(bundle.otherLaws, answers, profileAnswersOf(profile, bundle.applicability));
  const other = outputs.findings as Finding[];
  const result: ApplicabilityResult = {
    ...prev,
    findings: [...prev.findings.filter((f) => f.regulation === "AI_ACT"), ...other],
    otherFindings: other,
    otherReasoning: reasoning,
    otherLawsAt: new Date().toISOString(),
    otherLawsContentVersion: bundle.version,
  };
  const applicability = result as unknown as Prisma.InputJsonObject;
  const updated = await tx.client.update({
    where: { id: client.id },
    data: { profile: { ...profile, ...answers }, applicability },
  });
  await audit(tx, actor, {
    entityType: "Client",
    entityId: client.id,
    action: "otherLaws.run",
    before: client.applicability ?? undefined,
    after: applicability,
  });
  await refreshDocuments(tx, actor, client.id, "other laws checked");
  return updated;
}

/** Spreadsheet import: every row becomes a system, complete or saved as incomplete; one document refresh at the end. */
export async function importSystems(tx: Tx, actor: Actor, client: Client, inputs: SystemInput[], fileName: string) {
  if (!inputs.length) throw new ValidationError("Choose at least one system to import.");
  const created: AiSystem[] = [];
  for (const input of inputs) {
    const incomplete = missingFields(input).length > 0;
    created.push(await createSystem(tx, actor, client, input, { incomplete, importedFrom: fileName, skipRefresh: true }));
  }
  await refreshDocuments(tx, actor, client.id, `${created.length} AI systems imported`);
  return created;
}
