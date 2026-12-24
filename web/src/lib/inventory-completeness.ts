// Whether an inventory record is complete. A system can be saved with only
// its name (data entry, Dec 2026) and completed later; it cannot be
// classified until it is complete, and the inventory PDF lists it as
// incomplete. Computed from the record, never stored.

type Record = {
  purpose: string;
  description?: string | null;
  ownerName: string;
  deploymentContext: string;
  origin: string | null;
  supplier: string | null;
  useType: string | null;
  autonomy: string | null;
  stage: string | null;
  affectedPersons?: string | null;
  areas: string[];
  capabilities: string[];
  capabilitiesOther: string | null;
  affectedGroups: string[];
  affectedOther: string | null;
  usedBy: string[];
  usedByOther: string | null;
};

/** Labels of the required fields still missing, in form order; empty when the record is complete. */
export function missingFields(s: Record): string[] {
  const out: string[] = [];
  if (!s.purpose) out.push("intended purpose");
  if (!s.origin) out.push("origin");
  if (s.origin && s.origin !== "BUILT" && !s.supplier) out.push("supplier");
  if (!s.ownerName) out.push("accountable owner");
  if (!s.deploymentContext) out.push("where it is deployed");
  if (!s.useType) out.push("use");
  if (s.usedBy.includes("other") && !s.usedByOther) out.push("who else uses it");
  if (!s.areas.length) out.push("area of use");
  if (s.affectedGroups.includes("other") && !s.affectedOther) out.push("who else is affected");
  if (s.capabilities.includes("other") && !s.capabilitiesOther) out.push("what else it does");
  if (!s.autonomy) out.push("autonomy");
  if (!s.stage) out.push("stage");
  return out;
}

export function isComplete(s: Record): boolean {
  return missingFields(s).length === 0;
}

/** "origin, use and stage" */
export function missingSentence(missing: string[]): string {
  if (missing.length <= 1) return missing.join("");
  return `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
}
