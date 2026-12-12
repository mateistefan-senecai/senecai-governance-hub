import type { TagTone } from "@/components/ui/tag";

export const RISK_LABEL: Record<string, string> = {
  PROHIBITED: "Prohibited",
  HIGH_RISK: "High-risk",
  LIMITED: "Limited risk",
  MINIMAL: "Minimal risk",
  OUT_OF_SCOPE: "Out of scope",
};

export const RISK_TONE: Record<string, TagTone> = {
  PROHIBITED: "ink-fill",
  HIGH_RISK: "gold-fill",
  LIMITED: "outline",
  MINIMAL: "muted",
  OUT_OF_SCOPE: "muted",
};

export const ROLE_LABEL: Record<string, string> = {
  provider: "Provider",
  deployer: "Deployer",
  importer: "Importer",
  distributor: "Distributor",
};

export const OBLIGATION_STATUS_LABEL: Record<string, string> = {
  NOT_ASSESSED: "Not assessed",
  COMPLIANT: "Compliant",
  PARTIAL: "Partial",
  GAP: "Gap",
};

export const OBLIGATION_STATUS_TONE: Record<string, TagTone> = {
  NOT_ASSESSED: "muted",
  COMPLIANT: "outline",
  PARTIAL: "prelim",
  GAP: "gold-fill",
};

export const CLASSIFICATION_STATUS_LABEL: Record<string, string> = {
  PRELIMINARY: "Preliminary",
  CONFIRMED: "Confirmed",
  OVERRIDDEN: "Overridden",
};

export const ORIGIN_LABEL: Record<string, string> = { BUILT: "Built in-house", BOUGHT: "Bought", EMBEDDED: "Built on a third-party model" };
/** The origin options as the inventory form asks them. */
export const ORIGIN_FORM_LABEL: Record<string, string> = {
  BUILT: "Built by the company, from scratch or on open-source models",
  EMBEDDED: "Built by the company on a third-party model or AI service (e.g. through the OpenAI, Anthropic or Google API)",
  BOUGHT: "Bought or licensed from a supplier and used as it is",
};
/** Who uses a system (descriptive, step 1). */
export const USED_BY_LABEL: Record<string, string> = {
  employees: "The company's own staff",
  customerStaff: "Staff of the organisations it is sold to (e.g. teachers, recruiters, doctors)",
  customers: "Consumers or end users directly",
  public: "The general public",
  other: "Someone else",
};
export const USE_TYPE_LABEL: Record<string, string> = {
  PRODUCT: "Supplied to others (sold or provided to other organisations or people)",
  INTERNAL: "Used by the company itself (including in services to its own customers)",
  HYBRID: "Both",
};
export const AUTONOMY_LABEL: Record<string, string> = {
  ADVISORY: "Advisory (human in the loop)",
  PARTIAL: "Partly automated (human on the loop)",
  FULL: "Fully automated",
};
export const STAGE_LABEL: Record<string, string> = { PLANNED: "Planned", PILOT: "Pilot", PRODUCTION: "In production", RETIRED: "Retired" };
export const MEMBER_ROLE_LABEL: Record<string, string> = { ORG_ADMIN: "Org admin", REVIEWER: "Reviewer", COMPANY_USER: "Company user" };
export const ORG_TYPE_LABEL: Record<string, string> = { CONSULTANCY: "Consultancy", LAW_FIRM: "Law firm", COMPANY: "Company" };
export const VENDOR_STATUS_LABEL: Record<string, string> = {
  TO_REQUEST: "To request",
  REQUESTED: "Requested",
  RECEIVED: "Received",
  NOT_AVAILABLE: "Not available",
};
export const ACTION_STATUS_LABEL: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", DONE: "Done" };
export const EFFORT_LABEL: Record<string, string> = { S: "Small", M: "Medium", L: "Large" };

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function roleList(roles: string[]): string {
  return roles.length ? roles.map((r) => ROLE_LABEL[r] ?? r).join(" & ") : "No role";
}

export const EVIDENCE_QUALITY_LABEL: Record<string, string> = {
  SUFFICIENT: "Sufficient",
  PARTIAL: "Partial",
  INSUFFICIENT: "Insufficient",
};

export const EVIDENCE_QUALITY_TONE: Record<string, TagTone> = {
  SUFFICIENT: "outline",
  PARTIAL: "prelim",
  INSUFFICIENT: "gold-fill",
};

/** "5 across 3 systems": an obligation count with the number of systems it spans. */
export function obligationCount(obligations: number, systems: number): string {
  if (!systems) return String(obligations);
  return `${obligations} across ${systems} system${systems === 1 ? "" : "s"}`;
}
