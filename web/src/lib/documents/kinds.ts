// The PDF deliverables of spec §4. Five of the six workflow steps produce a
// PDF (the evidence step does not: its result appears in the gap assessment
// as an evidence index), plus the AI Act Compliance Report that brings them
// together. The report is the central deliverable and is listed first; the
// five are its modules, for when only one part is needed (decided 12 Dec
// 2026; the spec calls the report the "combined pack", kind PACK).

import type { DocumentKind, DocumentState } from "@/generated/prisma/enums";

export type KindDef = {
  kind: DocumentKind;
  title: string;
  step: string;
  /** "Main provisions" column of the spec §4 table. */
  provisions: string;
  description: string;
};

export const DOCUMENT_KINDS: KindDef[] = [
  {
    kind: "PACK",
    title: "AI Act Compliance Report",
    step: "Full report · steps 1 to 6",
    provisions: "Arts. 3 to 27, 43, 47 to 50, 72, 73; Annexes I and III",
    description:
      "The full report on where the company stands under the AI Act, under one cover and one review. An overview lists every AI system once; each system then has one chapter with its record, risk classification, and obligations with their assessment and evidence. The compliance roadmap closes the report.",
  },
  {
    kind: "INVENTORY",
    title: "AI inventory",
    step: "Step 1",
    provisions: "Arts. 3 and 26; Art. 4 (AI literacy)",
    description:
      "Every AI system the company builds, buys or embeds, with owner, supplier, purpose, data used, where deployed, and the company’s role for each.",
  },
  {
    kind: "CLASSIFICATION",
    title: "Risk classification",
    step: "Step 2",
    provisions: "Arts. 5, 6, 50; Annexes I and III",
    description:
      "For each system: role, prohibited-practice screen, high-risk test, transparency duties, and the reasoning behind each answer.",
  },
  {
    kind: "OBLIGATIONS",
    title: "Obligation mapping",
    step: "Step 3",
    provisions: "Arts. 8 to 27, 43, 47 to 49, 72, 73",
    description:
      "For each system, the obligations that follow from its classification, who carries them (provider or deployer), and the date each applies.",
  },
  {
    kind: "GAP_ASSESSMENT",
    title: "Gap assessment",
    step: "Step 5",
    provisions: "Same, plus linked evidence",
    description:
      "Each obligation scored compliant, partial or gap, with a readiness score and the reasons. Stage 1: an initial assessment from the questionnaire answers and the client interview.",
  },
  {
    kind: "ROADMAP",
    title: "Compliance roadmap",
    step: "Step 6",
    provisions: "All obligations in the gap assessment",
    description:
      "Prioritised actions in phases, each tagged legal or technical, with owner, effort and status, and a path to request implementation.",
  },
];

export const KIND_BY_ID = new Map(DOCUMENT_KINDS.map((k) => [k.kind, k]));

/** The modules the report brings together, in workflow order. */
export const MODULE_KINDS: Exclude<DocumentKind, "PACK">[] = ["INVENTORY", "CLASSIFICATION", "OBLIGATIONS", "GAP_ASSESSMENT", "ROADMAP"];

export const STATE_LABEL: Record<DocumentState, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
  RELEASED: "Released to client",
};

export function isDocumentKind(v: string): v is DocumentKind {
  return KIND_BY_ID.has(v as DocumentKind);
}
