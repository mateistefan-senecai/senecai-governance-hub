// Excel side of the spreadsheet import: the template and reading an upload.
// Files are read in memory (ExcelJS's buffer loader); nothing touches disk.

import ExcelJS from "exceljs";
import { MAX_ROWS, columns, type SheetFacts } from "./systems-sheet";

const SHEET = "AI systems";

export async function buildTemplate(facts: SheetFacts): Promise<Buffer> {
  const cols = columns(facts);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Actum by SenecAI";
  const ws = wb.addWorksheet(SHEET, { views: [{ state: "frozen", ySplit: 2 }] });
  const opts = wb.addWorksheet("Options");

  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2A37" } };
  head.alignment = { vertical: "middle", wrapText: true };
  head.height = 30;
  const hints = ws.addRow(Object.fromEntries(cols.map((c) => [c.key, c.hint])));
  hints.font = { italic: true, color: { argb: "FF6B7280" }, size: 9 };
  hints.alignment = { wrapText: true, vertical: "top" };
  hints.height = 42;

  // One column of the Options sheet per column with options; single choices get a drop-down.
  opts.getCell(1, 1).value = "The values each column accepts. Several values in one cell are separated by ;";
  opts.getCell(1, 1).font = { italic: true };
  let oc = 1;
  cols.forEach((c, i) => {
    if (!c.options) return;
    const labels = Object.values(c.options).map((l) => l[0]);
    opts.getCell(2, oc).value = c.header;
    opts.getCell(2, oc).font = { bold: true };
    labels.forEach((l, j) => (opts.getCell(3 + j, oc).value = l));
    opts.getColumn(oc).width = Math.min(60, Math.max(18, ...labels.map((l) => l.length)));
    if (c.kind === "choice") {
      const letter = opts.getColumn(oc).letter;
      const range = `Options!$${letter}$3:$${letter}$${2 + labels.length}`;
      for (let r = 3; r <= MAX_ROWS + 2; r++) {
        ws.getCell(r, i + 1).dataValidation = { type: "list", allowBlank: true, formulae: [range], showErrorMessage: false };
      }
    }
    oc++;
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** The first sheet named "AI systems" (or the first sheet) as rows of cell text. */
export async function readXlsx(bytes: ArrayBuffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes);
  const ws = wb.getWorksheet(SHEET) ?? wb.worksheets[0];
  if (!ws) return [];
  const rows: string[][] = [];
  const last = Math.min(ws.rowCount, MAX_ROWS + 10);
  for (let r = 1; r <= last; r++) {
    const row = ws.getRow(r);
    const cells: string[] = [];
    for (let c = 1; c <= Math.min(row.cellCount, 40); c++) cells.push(cellText(row.getCell(c)));
    rows.push(cells);
  }
  return rows;
}

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && "hyperlink" in v && typeof v.hyperlink === "string") {
    return typeof v.text === "string" ? v.text : v.hyperlink;
  }
  try {
    return cell.text ?? "";
  } catch {
    return String(v);
  }
}
