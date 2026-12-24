// Spreadsheet import of AI systems (data entry, Dec 2026). The template has
// one row per system and the columns of the inventory form; choices are
// written as their labels (or the short part before a bracket). A row is
// turned into the same SystemInput the form produces and saved through the
// same service: complete when every required field is there, otherwise as
// incomplete. Nothing here decides anything legal: the classification still
// runs on each system afterwards.

import type { Question } from "@/lib/content/types";
import type { SystemInput } from "@/lib/services/inventory";
import { missingFields } from "@/lib/inventory-completeness";
import { AUTONOMY_LABEL, ORIGIN_LABEL, STAGE_LABEL, USED_BY_LABEL, USE_TYPE_LABEL } from "@/lib/labels";

export const MAX_ROWS = 200;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export type SheetFacts = { areas: Question; affectedGroups: Question; capabilities: Question };

type Kind = "text" | "longText" | "choice" | "multi" | "list";
type Column = {
  key: keyof SystemInput;
  header: string;
  hint: string;
  kind: Kind;
  /** Option id → label(s) the cell may use. The first label is the one the template lists. */
  options?: Record<string, string[]>;
  width: number;
};

/** Short labels for the sheet; the form's longer labels are accepted too. */
const ORIGIN_SHEET: Record<string, string[]> = {
  BUILT: ["Built in-house", ORIGIN_LABEL.BUILT],
  EMBEDDED: ["Built on a third-party model", "Embedded"],
  BOUGHT: ["Bought", "Bought or licensed"],
};
const USE_SHEET: Record<string, string[]> = {
  PRODUCT: ["Supplied to others", USE_TYPE_LABEL.PRODUCT],
  INTERNAL: ["Used by the company itself", USE_TYPE_LABEL.INTERNAL, "Internal"],
  HYBRID: ["Both", "Hybrid"],
};
const USED_BY_SHEET: Record<string, string[]> = {
  employees: ["Own staff", USED_BY_LABEL.employees],
  customerStaff: ["Staff of customer organisations", USED_BY_LABEL.customerStaff],
  customers: ["Consumers or end users", USED_BY_LABEL.customers],
  public: ["General public", USED_BY_LABEL.public],
  other: ["Someone else", USED_BY_LABEL.other],
};
const AUTONOMY_SHEET: Record<string, string[]> = {
  ADVISORY: ["Advisory", AUTONOMY_LABEL.ADVISORY],
  PARTIAL: ["Partly automated", AUTONOMY_LABEL.PARTIAL],
  FULL: ["Fully automated", AUTONOMY_LABEL.FULL],
};
const STAGE_SHEET: Record<string, string[]> = Object.fromEntries(Object.entries(STAGE_LABEL).map(([k, v]) => [k, [v]]));

function factOptions(q: Question): Record<string, string[]> {
  return Object.fromEntries((q.options ?? []).map((o) => [o.id, [o.label]]));
}

export function columns(facts: SheetFacts): Column[] {
  return [
    { key: "name", header: "Name", hint: "Required. One row per AI system.", kind: "text", width: 26 },
    { key: "purpose", header: "Intended purpose", hint: "What the system is used for, in one or two sentences.", kind: "longText", width: 40 },
    { key: "description", header: "How it works, technically", hint: "The model or technique, what goes in, what comes out.", kind: "longText", width: 40 },
    { key: "productUrl", header: "Product link", hint: "Optional. Starts with https://", kind: "text", width: 26 },
    { key: "origin", header: "Origin", hint: "One option.", kind: "choice", options: ORIGIN_SHEET, width: 26 },
    { key: "supplier", header: "Supplier", hint: "For bought systems or systems built on a third-party model.", kind: "text", width: 22 },
    { key: "ownerName", header: "Accountable owner", hint: "Full name.", kind: "text", width: 22 },
    { key: "ownerRole", header: "Owner's role", hint: "Optional.", kind: "text", width: 20 },
    { key: "deploymentContext", header: "Where it is deployed", hint: "Departments, channels, countries.", kind: "text", width: 26 },
    { key: "useType", header: "Use", hint: "One option.", kind: "choice", options: USE_SHEET, width: 24 },
    { key: "usedBy", header: "Who uses it", hint: "One or more options, separated by ;", kind: "multi", options: USED_BY_SHEET, width: 26 },
    { key: "usedByOther", header: "Who else uses it", hint: "If you wrote \"Someone else\".", kind: "text", width: 20 },
    { key: "areas", header: "Area of use", hint: "One or more options, separated by ;", kind: "multi", options: factOptions(facts.areas), width: 30 },
    { key: "affectedGroups", header: "Who is affected", hint: "Optional. One or more options, separated by ;", kind: "multi", options: factOptions(facts.affectedGroups), width: 30 },
    { key: "affectedOther", header: "Who else is affected", hint: "If you wrote \"Someone else\".", kind: "text", width: 20 },
    { key: "affectedPersons", header: "Who is affected, in a sentence", hint: "Optional. Who and roughly how many.", kind: "longText", width: 30 },
    { key: "capabilities", header: "What the system does", hint: "Optional. One or more options, separated by ;", kind: "multi", options: factOptions(facts.capabilities), width: 30 },
    { key: "capabilitiesOther", header: "What else it does", hint: "If you wrote \"Something else\".", kind: "text", width: 20 },
    { key: "dataCategories", header: "Data used", hint: "Optional. Separated by ; or commas.", kind: "list", width: 26 },
    { key: "autonomy", header: "Autonomy", hint: "One option.", kind: "choice", options: AUTONOMY_SHEET, width: 20 },
    { key: "stage", header: "Stage", hint: "One option.", kind: "choice", options: STAGE_SHEET, width: 16 },
  ];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** The labels a cell may use for an option: each label, the part before its bracket, and the id. */
function aliases(id: string, labels: string[]): string[] {
  const out = new Set([norm(id)]);
  for (const l of labels) {
    out.add(norm(l));
    const short = l.split(" (")[0];
    if (short.length >= 4) out.add(norm(short));
  }
  return [...out];
}

function matcher(options: Record<string, string[]>) {
  const map = new Map<string, string>();
  for (const [id, labels] of Object.entries(options)) for (const a of aliases(id, labels)) if (!map.has(a)) map.set(a, id);
  return (cell: string) => map.get(norm(cell));
}

export type ImportRow = {
  /** Spreadsheet line, for messages (the header is line 1). */
  line: number;
  input: SystemInput;
  /** Required fields still missing: the system is saved as incomplete. */
  missing: string[];
  /** Values that could not be read and were left out. */
  issues: string[];
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** One spreadsheet row (header → cell text) as a system record. */
export function rowToInput(cells: Record<string, string>, cols: Column[], line: number): ImportRow {
  const issues: string[] = [];
  const get = (c: Column) => (cells[c.key] ?? "").trim();
  const value: Record<string, unknown> = {};
  for (const c of cols) {
    const raw = get(c);
    if (c.kind === "text" || c.kind === "longText") {
      value[c.key] = clip(raw, c.kind === "text" ? 300 : 2000);
    } else if (c.kind === "list") {
      value[c.key] = raw ? [...new Set(raw.split(/[;,\n]/).map((x) => clip(x.trim(), 100)).filter(Boolean))].slice(0, 30) : [];
    } else {
      const match = matcher(c.options!);
      const parts = raw ? raw.split(c.kind === "multi" ? /[;\n]/ : /\n/).map((x) => x.trim()).filter(Boolean) : [];
      const ids: string[] = [];
      for (const p of parts) {
        const id = match(p);
        if (id) ids.push(id);
        else issues.push(`${c.header}: "${clip(p, 60)}" is not one of the options, so it was left out.`);
      }
      if (c.kind === "choice") {
        if (ids.length > 1) issues.push(`${c.header}: only one option is allowed; "${clip(parts[0], 60)}" was kept.`);
        value[c.key] = ids[0] ?? null;
      } else {
        value[c.key] = [...new Set(ids)];
      }
    }
  }
  const s = value as Record<string, string & string[]>;
  const orNull = (x: string) => x || null;
  const input: SystemInput = {
    name: s.name,
    purpose: s.purpose,
    description: orNull(s.description),
    ownerName: s.ownerName,
    ownerRole: orNull(s.ownerRole),
    origin: (value.origin as SystemInput["origin"]) ?? null,
    supplier: orNull(s.supplier),
    dataCategories: s.dataCategories,
    deploymentContext: s.deploymentContext,
    useType: (value.useType as SystemInput["useType"]) ?? null,
    autonomy: (value.autonomy as SystemInput["autonomy"]) ?? null,
    stage: (value.stage as SystemInput["stage"]) ?? null,
    affectedPersons: orNull(s.affectedPersons),
    areas: s.areas,
    affectedGroups: s.affectedGroups,
    capabilities: s.capabilities,
    capabilitiesOther: s.capabilities.includes("other") ? orNull(s.capabilitiesOther) : null,
    usedBy: s.usedBy,
    usedByOther: s.usedBy.includes("other") ? orNull(s.usedByOther) : null,
    affectedOther: s.affectedGroups.includes("other") ? orNull(s.affectedOther) : null,
    productUrl: orNull(s.productUrl),
  };
  if (input.productUrl && !/^https?:\/\/\S+$/i.test(input.productUrl)) {
    issues.push(`Product link: "${clip(input.productUrl, 60)}" does not start with https://, so it was left out.`);
    input.productUrl = null;
  }
  return { line, input, missing: missingFields(input), issues };
}

/** Rows of cell text (first row: headers) → system records. Headers match by text, case and accents ignored. */
export function rowsToInputs(rows: string[][], facts: SheetFacts): { rows: ImportRow[]; error?: string } {
  const cols = columns(facts);
  const headerIndex = rows.findIndex((r) => r.some((c) => norm(c) === "name"));
  if (headerIndex < 0) return { rows: [], error: "No \"Name\" column was found. Use the template: its first row holds the column names." };
  const byHeader = new Map<string, Column>();
  for (const c of cols) {
    byHeader.set(norm(c.header), c);
    byHeader.set(norm(c.key), c);
  }
  const header = rows[headerIndex].map((h) => byHeader.get(norm(h)));
  const out: ImportRow[] = [];
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const r = rows[i];
    const cells: Record<string, string> = {};
    header.forEach((c, j) => {
      if (c && r[j] !== undefined) cells[c.key] = String(r[j]);
    });
    // The template's hint row and blank rows are skipped.
    if (!cells.name?.trim() || /^required\. one row per ai system/i.test(cells.name.trim())) continue;
    if (out.length >= MAX_ROWS) return { rows: out, error: `Only the first ${MAX_ROWS} systems are read; split the file to import more.` };
    out.push(rowToInput(cells, cols, i + 1));
  }
  if (!out.length) return { rows: [], error: "The file has no systems: fill in at least the Name column." };
  return { rows: out };
}

/** A small CSV reader (quotes, "" escapes, line breaks in quotes); the separator is ; or , whichever the header uses. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * A record sent back by the browser at the confirm step, checked again field
 * by field: only known keys, text clipped, choices and ticks limited to the
 * options of the current content. Anything else is dropped.
 */
export function sanitizeInput(raw: unknown, facts: SheetFacts): SystemInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const cells: Record<string, string> = {};
  for (const c of columns(facts)) {
    const v = r[c.key];
    if (c.kind === "choice") {
      cells[c.key] = typeof v === "string" && c.options![v] ? c.options![v][0] : "";
    } else if (c.kind === "multi") {
      cells[c.key] = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!c.options![x]).map((x) => c.options![x][0]).join(";") : "";
    } else if (c.kind === "list") {
      cells[c.key] = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.replace(/[;,\n]/g, " ")).join(";") : "";
    } else {
      cells[c.key] = typeof v === "string" ? v : "";
    }
  }
  return rowToInput(cells, columns(facts), 0).input;
}
