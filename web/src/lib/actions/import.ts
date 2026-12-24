"use server";

import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { ForbiddenError, requireClient } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { systemFormFacts } from "@/lib/content/facts";
import { ValidationError } from "@/lib/services/classification";
import { aiActApplies, importSystems } from "@/lib/services/inventory";
import { MAX_FILE_BYTES, MAX_ROWS, parseCsv, rowsToInputs, sanitizeInput, type ImportRow } from "@/lib/import/systems-sheet";
import { readXlsx } from "@/lib/import/xlsx";
import { missingFields } from "@/lib/inventory-completeness";
import { actor, run, str } from "./run";

export type ImportState = {
  /** Changes on every successful read, so the preview re-renders. */
  runId?: number;
  fileName?: string;
  rows?: (ImportRow & { duplicate: boolean })[];
  /** A note on the whole file, e.g. rows beyond the limit. */
  warning?: string;
  error?: string;
};

/**
 * Step 1 of the spreadsheet import: read the file and show what would be
 * imported. Nothing is saved here.
 */
export async function previewImportAction(clientId: string, _prev: ImportState, form: FormData): Promise<ImportState> {
  try {
    const ctx = await getCtx();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ValidationError("Choose the filled-in spreadsheet (.xlsx or .csv).");
    if (file.size > MAX_FILE_BYTES) throw new ValidationError("The file is larger than 2 MB. Split it into smaller files.");
    const name = file.name.slice(0, 120);
    const bytes = await file.arrayBuffer();
    const isXlsx = /\.xlsx$/i.test(name) || new Uint8Array(bytes.slice(0, 2)).join(",") === "80,75"; // "PK": a zip
    const isCsv = /\.(csv|txt)$/i.test(name);
    if (!isXlsx && !isCsv) throw new ValidationError("Upload an Excel file (.xlsx) or a CSV file. Older .xls files: save them as .xlsx first.");

    let cells: string[][];
    try {
      cells = isXlsx ? await readXlsx(bytes) : parseCsv(new TextDecoder("utf-8").decode(bytes));
    } catch {
      throw new ValidationError("The file could not be read. Save it again as .xlsx from Excel or Google Sheets and retry.");
    }

    const { facts, existing } = await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      if (!aiActApplies(client)) throw new ValidationError("Complete the applicability check first: the inventory opens once the AI Act applies.");
      const systems = await tx.aiSystem.findMany({ where: { clientId: client.id }, select: { name: true } });
      return {
        facts: systemFormFacts((await getCurrentContent(tx)).classification),
        existing: new Set(systems.map((s) => s.name.trim().toLowerCase())),
      };
    });
    const { rows, error } = rowsToInputs(cells, facts);
    if (!rows.length) throw new ValidationError(error ?? "The file has no systems.");
    const seen = new Set<string>();
    const marked = rows.map((r) => {
      const key = r.input.name.trim().toLowerCase();
      const duplicate = existing.has(key) || seen.has(key);
      seen.add(key);
      return { ...r, duplicate };
    });
    return { runId: Date.now(), fileName: name, rows: marked, warning: error };
  } catch (e) {
    if (e instanceof ValidationError || e instanceof ForbiddenError) return { error: e.message };
    throw e;
  }
}

/**
 * Step 2: save the rows the person kept. The browser sends the records back;
 * each is checked again against the current options before it is saved.
 */
export async function confirmImportAction(clientId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/import`, async () => {
    let payload: unknown;
    try {
      payload = JSON.parse(str(form, "payload"));
    } catch {
      throw new ValidationError("The import could not be read. Upload the file again.");
    }
    const all = Array.isArray(payload) ? payload.slice(0, MAX_ROWS) : [];
    const keep = new Set(form.getAll("include").map((v) => Number(v)));
    const fileName = str(form, "fileName").slice(0, 120) || "spreadsheet";

    const created = await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      const facts = systemFormFacts((await getCurrentContent(tx)).classification);
      const inputs = all
        .map((raw, i) => (keep.has(i) ? sanitizeInput(raw, facts) : null))
        .filter((x): x is NonNullable<typeof x> => !!x && !!x.name);
      return importSystems(tx, actor(ctx), client, inputs, fileName);
    });
    const incomplete = created.filter((s) => missingFields(s).length).length;
    return {
      to: `/clients/${clientId}/inventory`,
      notice:
        `${created.length} system${created.length === 1 ? "" : "s"} imported.` +
        (incomplete ? ` ${incomplete} ${incomplete === 1 ? "is" : "are"} incomplete: open ${incomplete === 1 ? "it" : "them"} to fill in what is missing.` : " Next, classify each one."),
    };
  });
}
