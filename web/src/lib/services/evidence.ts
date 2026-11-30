// Step 4: evidence (spec §4–5, concept note §5). For each obligation that
// applies, the legal content lists the evidence expected; the client adds
// files, links or notes against those items, and a reviewer rates each one
// sufficient, partial or insufficient. From the evidence the platform
// proposes a status for the obligation (compliant, partial or gap); the
// reviewer confirms it in the gap assessment. Adding, rating or removing
// evidence after an obligation was assessed reopens the assessment.
//
// Lean version for the pilot: files live in the EU database (4 MB each);
// templates with AI drafting, expiry and review dates, file versions and
// automatic links to vendor documents come later (docs/backlog.md).

import { createHash } from "node:crypto";
import type { Tx } from "@/lib/tenant";
import type { EvidenceKind, EvidenceQuality, MemberRole, ObligationStatus } from "@/generated/prisma/enums";
import type { SystemObligation } from "@/generated/prisma/client";
import type { ContentBundle } from "@/lib/content/types";
import { ForbiddenError } from "@/lib/authz";
import { refreshDocuments } from "@/lib/documents/freshness";
import { audit, type Actor } from "./audit";
import { ValidationError } from "./classification";

export const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;
/** Evidence that is not one of the expected items, e.g. a broader policy. */
export const OTHER_REQUIREMENT = "Other";

/** File types accepted as evidence: documents, spreadsheets, slides, images, text. */
const EXTENSIONS: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/markdown",
  json: "application/json",
};
export const ACCEPTED_EXTENSIONS = Object.keys(EXTENSIONS);

export type EvidenceActor = Actor & { role: MemberRole };

export type EvidenceInput = {
  requirement: string;
  kind: EvidenceKind;
  title?: string;
  url?: string;
  note?: string;
  file?: { name: string; bytes: Uint8Array } | null;
};

type Rated = { requirement: string; quality: EvidenceQuality | null };

/**
 * The status the evidence supports: compliant when every expected item has
 * evidence rated sufficient; partial when there is any evidence not rated
 * insufficient; gap otherwise.
 */
export function proposeStatus(expected: string[], items: Rated[]): ObligationStatus {
  const usable = items.filter((i) => i.quality !== "INSUFFICIENT");
  if (expected.length && expected.every((r) => items.some((i) => i.requirement === r && i.quality === "SUFFICIENT"))) return "COMPLIANT";
  return usable.length ? "PARTIAL" : "GAP";
}

/** How many expected items have at least one piece of evidence not rated insufficient. */
export function completeness(expected: string[], items: Rated[]) {
  const provided = expected.filter((r) => items.some((i) => i.requirement === r && i.quality !== "INSUFFICIENT")).length;
  return { provided, expected: expected.length };
}

/** Completeness summed over obligations; null when nothing is expected. */
export function percent(parts: { provided: number; expected: number }[]): number | null {
  const expected = parts.reduce((s, p) => s + p.expected, 0);
  if (!expected) return null;
  return Math.round((parts.reduce((s, p) => s + p.provided, 0) / expected) * 100);
}

function expectedFor(bundle: ContentBundle, so: Pick<SystemObligation, "obligationKey">): string[] {
  return bundle.obligations.find((o) => o.key === so.obligationKey)?.evidenceExpected ?? [];
}

/** After any change to an obligation's evidence: new proposal, reopened assessment, outdated PDFs. */
async function evidenceChanged(tx: Tx, actor: Actor, so: SystemObligation, bundle: ContentBundle, cause: string) {
  const items = await tx.evidenceItem.findMany({ where: { systemObligationId: so.id }, select: { requirement: true, quality: true } });
  const proposedStatus = proposeStatus(expectedFor(bundle, so), items);
  // The current status, not the caller's copy, decides whether this reopens an assessment.
  const { status } = await tx.systemObligation.findUniqueOrThrow({ where: { id: so.id }, select: { status: true } });
  await tx.systemObligation.update({
    where: { id: so.id },
    data: { proposedStatus, ...(status !== "NOT_ASSESSED" ? { needsReassessment: true } : {}) },
  });
  await refreshDocuments(tx, actor, so.clientId, cause);
}

function checkFile(file: { name: string; bytes: Uint8Array }) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!EXTENSIONS[ext]) {
    throw new ValidationError(`This file type is not accepted. Use one of: ${ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(", ")}.`);
  }
  if (!file.bytes.byteLength) throw new ValidationError("The file is empty.");
  if (file.bytes.byteLength > MAX_EVIDENCE_BYTES) throw new ValidationError("The file is larger than 4 MB. Upload a smaller file, or add a link to where it is kept.");
  return EXTENSIONS[ext];
}

export async function addEvidence(tx: Tx, actor: EvidenceActor, so: SystemObligation, input: EvidenceInput, bundle: ContentBundle) {
  if (!so.active) throw new ValidationError("This obligation no longer applies.");
  const expected = expectedFor(bundle, so);
  if (input.requirement !== OTHER_REQUIREMENT && !expected.includes(input.requirement)) {
    throw new ValidationError("Choose which expected item this evidence is for.");
  }
  const title = (input.title ?? "").trim().slice(0, 200);
  const data: {
    title: string;
    url?: string;
    note?: string;
    fileName?: string;
    mimeType?: string;
    byteSize?: number;
    sha256?: string;
  } = { title };

  if (input.kind === "FILE") {
    if (!input.file) throw new ValidationError("Choose a file to upload.");
    data.mimeType = checkFile(input.file);
    data.fileName = input.file.name.slice(0, 200);
    data.byteSize = input.file.bytes.byteLength;
    data.sha256 = createHash("sha256").update(input.file.bytes).digest("hex");
    data.title = title || data.fileName;
  } else if (input.kind === "LINK") {
    const url = (input.url ?? "").trim();
    let parsed: URL | null = null;
    try {
      parsed = new URL(url);
    } catch {}
    if (!parsed || !["https:", "http:"].includes(parsed.protocol)) throw new ValidationError("Enter a full web address, starting with https://.");
    data.url = parsed.toString().slice(0, 2000);
    data.title = title || parsed.hostname;
  } else {
    const note = (input.note ?? "").trim();
    if (note.length < 20) throw new ValidationError("Describe the evidence in at least a sentence.");
    data.note = note.slice(0, 4000);
    if (!data.title) throw new ValidationError("Give the note a short title.");
  }

  const item = await tx.evidenceItem.create({
    data: {
      organizationId: so.organizationId,
      clientId: so.clientId,
      systemObligationId: so.id,
      requirement: input.requirement,
      kind: input.kind,
      addedById: actor.userId,
      addedByName: actor.userName,
      ...data,
    },
  });
  if (input.kind === "FILE" && input.file) {
    await tx.evidenceFile.create({ data: { organizationId: so.organizationId, evidenceId: item.id, data: Buffer.from(input.file.bytes) } });
  }
  await audit(tx, actor, {
    entityType: "EvidenceItem",
    entityId: item.id,
    action: "evidence.added",
    after: { obligation: so.obligationKey, systemObligationId: so.id, requirement: item.requirement, kind: item.kind, title: item.title, sha256: item.sha256 },
  });
  await evidenceChanged(tx, actor, so, bundle, "evidence added");
  return item;
}

export async function rateEvidence(
  tx: Tx,
  actor: EvidenceActor,
  clientId: string,
  itemId: string,
  quality: EvidenceQuality,
  comment: string,
  bundle: ContentBundle,
) {
  if (actor.role !== "REVIEWER" && actor.role !== "ORG_ADMIN") throw new ForbiddenError("Only a reviewer rates evidence.");
  if (!["SUFFICIENT", "PARTIAL", "INSUFFICIENT"].includes(quality)) throw new ValidationError("Choose sufficient, partial or insufficient.");
  const text = comment.trim();
  if (quality !== "SUFFICIENT" && text.length < 5) throw new ValidationError("Say what is missing, so the client knows what to add.");
  const item = await tx.evidenceItem.findFirst({ where: { id: itemId, clientId }, include: { systemObligation: true } });
  if (!item) throw new ValidationError("That evidence no longer exists.");
  await tx.evidenceItem.update({
    where: { id: item.id },
    data: { quality, qualityComment: text || null, reviewedById: actor.userId, reviewedByName: actor.userName, reviewedAt: new Date() },
  });
  await audit(tx, actor, {
    entityType: "EvidenceItem",
    entityId: item.id,
    action: "evidence.rated",
    before: { quality: item.quality, comment: item.qualityComment },
    after: { quality, comment: text || null },
  });
  await evidenceChanged(tx, actor, item.systemObligation, bundle, "evidence rated");
}

/** The person who added it, or a reviewer. The audit log keeps the record. */
export async function removeEvidence(tx: Tx, actor: EvidenceActor, clientId: string, itemId: string, bundle: ContentBundle) {
  const item = await tx.evidenceItem.findFirst({ where: { id: itemId, clientId }, include: { systemObligation: true } });
  if (!item) throw new ValidationError("That evidence no longer exists.");
  const reviewer = actor.role === "REVIEWER" || actor.role === "ORG_ADMIN";
  if (!reviewer && item.addedById !== actor.userId) throw new ForbiddenError("Only the person who added it, or a reviewer, can remove evidence.");
  await tx.evidenceItem.delete({ where: { id: item.id } });
  await audit(tx, actor, {
    entityType: "EvidenceItem",
    entityId: item.id,
    action: "evidence.removed",
    before: { obligation: item.systemObligation.obligationKey, requirement: item.requirement, kind: item.kind, title: item.title, sha256: item.sha256, quality: item.quality },
  });
  await evidenceChanged(tx, actor, item.systemObligation, bundle, "evidence removed");
}

export async function readEvidenceFile(tx: Tx, clientId: string, itemId: string) {
  const item = await tx.evidenceItem.findFirst({ where: { id: itemId, clientId, kind: "FILE" }, include: { file: true } });
  if (!item?.file) return null;
  return { item, bytes: new Uint8Array(item.file.data) };
}
