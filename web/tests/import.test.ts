// Spreadsheet import and incomplete records (data entry, Dec 2026): the
// template round trip, reading cells into a record, the check of what the
// browser sends back, and which records count as complete. No database.
//
// Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { loadBundleFromDisk } from "../src/lib/content/load";
import { systemFormFacts } from "../src/lib/content/facts";
import { columns, parseCsv, rowsToInputs, sanitizeInput } from "../src/lib/import/systems-sheet";
import { buildTemplate, readXlsx } from "../src/lib/import/xlsx";
import { missingFields } from "../src/lib/inventory-completeness";

const facts = systemFormFacts(loadBundleFromDisk().classification);
const headers = columns(facts).map((c) => c.header);

function sheet(rows: Record<string, string>[]): string[][] {
  return [headers, ...rows.map((r) => headers.map((h) => r[h] ?? ""))];
}

test("the template reads back as headers and a hint row, which is skipped", async () => {
  const bytes = await buildTemplate(facts);
  const rows = await readXlsx(new Uint8Array(bytes).buffer);
  assert.deepEqual(rows[0].slice(0, 3), ["Name", "Intended purpose", "How it works, technically"]);
  const { rows: parsed, error } = rowsToInputs(rows, facts);
  assert.equal(parsed.length, 0);
  assert.match(error!, /no systems/);
});

test("a full row becomes a complete record; labels, short labels and ids are accepted", () => {
  const { rows } = rowsToInputs(
    sheet([
      {
        Name: "Tutor bot",
        "Intended purpose": "Answers students' questions about homework.",
        Origin: "built on a third-party model",
        Supplier: "Anthropic",
        "Accountable owner": "Ana Pop",
        "Where it is deployed": "Romania, web app",
        Use: "Supplied to others",
        "Who uses it": "Consumers or end users; own staff",
        "Area of use": "Education or training; business",
        "What the system does": "Chats or talks with people;generatesText",
        "Data used": "questions, homework, grades",
        Autonomy: "Advisory",
        Stage: "In production",
      },
    ]),
    facts,
  );
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.deepEqual(r.issues, []);
  assert.deepEqual(r.missing, []);
  assert.equal(r.input.origin, "EMBEDDED");
  assert.equal(r.input.useType, "PRODUCT");
  assert.deepEqual(r.input.usedBy, ["customers", "employees"]);
  assert.deepEqual(r.input.areas, ["education", "business"]);
  assert.deepEqual(r.input.capabilities, ["chats", "generatesText"]);
  assert.deepEqual(r.input.dataCategories, ["questions", "homework", "grades"]);
  assert.equal(r.input.stage, "PRODUCTION");
  assert.equal(r.line, 2);
});

test("a row with only a name is incomplete; unknown values are left out and reported", () => {
  const { rows } = rowsToInputs(sheet([{ Name: "Chat helper", Origin: "Made by aliens", "Area of use": "Space travel", "Product link": "www.x.com" }]), facts);
  const r = rows[0];
  assert.equal(r.input.origin, null);
  assert.deepEqual(r.input.areas, []);
  assert.equal(r.input.productUrl, null);
  assert.equal(r.issues.length, 3);
  assert.ok(r.missing.includes("intended purpose") && r.missing.includes("origin") && r.missing.includes("area of use"));
});

test("CSV with semicolons and quoted line breaks is read", () => {
  const csv = '\uFEFFName;Intended purpose;Area of use\r\n"CV screener";"Ranks CVs;\nfor recruiters";"Recruitment, HR or managing workers"\r\n';
  const { rows } = rowsToInputs(parseCsv(csv), facts);
  assert.equal(rows[0].input.name, "CV screener");
  assert.equal(rows[0].input.purpose, "Ranks CVs;\nfor recruiters");
  assert.deepEqual(rows[0].input.areas, ["employment"]);
});

test("what the browser sends back is checked again: unknown keys, options and types are dropped", () => {
  const clean = sanitizeInput(
    {
      name: "  Scorer ",
      origin: "HACKED",
      useType: "INTERNAL",
      areas: ["finance", "nope", 7],
      dataCategories: ["a;b", 3],
      organizationId: "someone-else",
      purpose: "x".repeat(5000),
    },
    facts,
  )!;
  assert.equal(clean.name, "Scorer");
  assert.equal(clean.origin, null);
  assert.equal(clean.useType, "INTERNAL");
  assert.deepEqual(clean.areas, ["finance"]);
  assert.deepEqual(clean.dataCategories, ["a b"]);
  assert.equal(clean.purpose.length, 2000);
  assert.equal("organizationId" in clean, false);
  assert.equal(sanitizeInput("nope", facts), null);
});

test("completeness: the supplier is needed only for bought or embedded systems, 'other' needs its text", () => {
  const base = {
    purpose: "p", ownerName: "o", deploymentContext: "d", origin: "BUILT", supplier: null, useType: "INTERNAL", autonomy: "ADVISORY",
    stage: "PILOT", areas: ["business"], capabilities: [], capabilitiesOther: null, affectedGroups: [], affectedOther: null, usedBy: [], usedByOther: null,
  };
  assert.deepEqual(missingFields(base), []);
  assert.deepEqual(missingFields({ ...base, origin: "BOUGHT" }), ["supplier"]);
  assert.deepEqual(missingFields({ ...base, usedBy: ["other"] }), ["who else uses it"]);
});
