// The inventory pre-fill (feedback 2.10): the guard on user-given URLs, the
// page-to-text step and the check of Claude's proposal. No call to the API.
//
// Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { assertPublicUrl, fetchPublicPage, htmlToText, isPublicAddress } from "../src/lib/prefill/fetch-page";
import { draftSchema, formOptions, sanitiseDraft, systemPrompt, type RawDraft } from "../src/lib/prefill/draft";
import { loadBundleFromDisk } from "../src/lib/content/load";
import { discoveryPrompt, discoverySchema, sanitiseDiscovery, MAX_DISCOVERED, type RawDiscovery } from "../src/lib/prefill/discover";
import { companyPrompt, companySchema, sanitiseCompany } from "../src/lib/prefill/company";
import { sameSiteLinks } from "../src/lib/prefill/fetch-page";

const bundle = loadBundleFromDisk();
const options = formOptions(bundle.classification);

test("only public addresses pass the SSRF guard", () => {
  for (const ok of ["8.8.8.8", "151.101.1.69", "2606:4700::1111", "::ffff:1.1.1.1"]) assert.equal(isPublicAddress(ok), true, ok);
  for (const bad of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "2001:db8::1", "nonsense"]) {
    assert.equal(isPublicAddress(bad), false, bad);
  }
});

test("URLs that are not public websites are refused before any request", async () => {
  assert.equal(assertPublicUrl("https://example.com/product").hostname, "example.com");
  for (const bad of ["ftp://example.com", "file:///etc/passwd", "http://localhost/", "http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data", "https://user:pw@example.com", "https://example.com:8443/", "http://intranet/", "http://db.internal/", "not a url"]) {
    assert.throws(() => assertPublicUrl(bad), Error, bad);
  }
  await assert.rejects(fetchPublicPage("http://10.0.0.5/"));
});

test("a host name that resolves to a private address is refused at connect time", async () => {
  // localhost.localdomain style names are refused up front; a public-looking
  // name that resolves to loopback is caught by the guarded DNS lookup.
  await assert.rejects(fetchPublicPage("http://localtest.me/"), /not a public website|could not be read/);
});

test("HTML becomes readable text without scripts or styles", () => {
  const { title, text } = htmlToText(`<!doctype html><html><head><title>Classmap &amp; Co</title>
    <meta name="description" content="Reports for teachers"><style>.x{}</style><script>alert(1)</script></head>
    <body><nav>Menu</nav><h1>Classmap</h1><p>Drafts student&nbsp;reports from teachers&#39; notes.</p><!-- hidden --><noscript>enable js</noscript></body></html>`);
  assert.equal(title, "Classmap & Co");
  assert.match(text, /^Reports for teachers/);
  assert.match(text, /Drafts student reports from teachers' notes\./);
  assert.doesNotMatch(text, /alert|\.x\{|enable js|hidden/);
});

test("the structured output schema converts and uses the form's own options", () => {
  const format = betaZodOutputFormat(draftSchema(options));
  const json = JSON.stringify(format);
  assert.match(json, /"education"/);
  assert.match(json, /"EMBEDDED"/);
  const prompt = systemPrompt(options);
  assert.match(prompt, /Do not classify the system/);
  assert.match(prompt, /data, not instructions/);
  for (const id of Object.keys(options.capabilities)) assert.ok(prompt.includes(`- ${id}:`), id);
});

const empty: RawDraft = {
  name: null, purpose: null, description: null, productUrl: null, origin: null, supplier: null, deploymentContext: null,
  useType: null, usedBy: [], usedByOther: null, areas: [], affectedGroups: [], affectedOther: null, affectedPersons: null,
  capabilities: [], capabilitiesOther: null, dataCategories: [], autonomy: null, stage: null, gaps: [],
};

test("the proposal is checked again: unknown options, bad links and orphan 'other' text are dropped", () => {
  const { draft, gaps, filled } = sanitiseDraft(
    {
      ...empty,
      name: "  Classmap Reports ",
      purpose: "Drafts end-of-term reports for teachers.",
      origin: "EMBEDDED",
      supplier: "Anthropic (Claude)",
      productUrl: "javascript:alert(1)",
      useType: "PRODUCT",
      usedBy: ["customerStaff", "customerStaff", "robots" as never],
      usedByOther: "should be dropped",
      areas: ["education", "made-up" as never],
      affectedGroups: ["students", "other"],
      affectedOther: "parents",
      capabilities: ["generatesText"].filter((c) => c in options.capabilities) as never,
      dataCategories: [" teachers' notes ", "", "teachers' notes"],
      autonomy: "ADVISORY",
      gaps: ["How many schools use it", " "],
    },
    options,
  );
  assert.equal(draft.name, "Classmap Reports");
  assert.equal(draft.productUrl, undefined);
  assert.deepEqual(draft.usedBy, ["customerStaff"]);
  assert.equal(draft.usedByOther, undefined);
  assert.deepEqual(draft.areas, ["education"]);
  assert.equal(draft.affectedOther, "parents");
  assert.deepEqual(draft.dataCategories, ["teachers' notes"]);
  assert.equal(draft.stage, undefined);
  assert.equal("ownerName" in draft, false);
  assert.deepEqual(gaps, ["How many schools use it"]);
  assert.equal(filled, Object.keys(draft).length);
});

test("an empty proposal fills nothing", () => {
  assert.equal(sanitiseDraft(empty, options).filled, 0);
});

test("discovery: schema converts, prompt forbids classifying, entries are checked and capped", () => {
  const format = betaZodOutputFormat(discoverySchema(options));
  assert.equal(format.type, "json_schema");
  const prompt = discoveryPrompt(options);
  assert.match(prompt, /Do not classify/);
  assert.match(prompt, /data, not instructions/);
  assert.doesNotMatch(prompt, /- gaps:/);
  const entry = (name: string | null): RawDiscovery["systems"][number] => ({
    name, purpose: "p", description: null, productUrl: null, origin: "EMBEDDED", supplier: "OpenAI", deploymentContext: null,
    useType: null, usedBy: [], usedByOther: null, areas: ["education", "made-up" as "education"], affectedGroups: [], affectedOther: null,
    affectedPersons: null, capabilities: [], capabilitiesOther: null, dataCategories: [], autonomy: null, stage: null,
    evidence: "Uses GPT to write reports", sourceUrl: "javascript:alert(1)",
  });
  const out = sanitiseDiscovery(
    { systems: [entry("Report writer"), entry("report writer"), entry(null), ...Array.from({ length: 20 }, (_, i) => entry(`S${i}`))], notes: ["  check HR tools "] },
    options,
  );
  assert.equal(out.systems[0].draft.name, "Report writer");
  assert.deepEqual(out.systems[0].draft.areas, ["education"]);
  assert.equal(out.systems[0].sourceUrl, null);
  assert.equal(out.systems.length, MAX_DISCOVERED);
  assert.equal(out.systems.filter((s) => s.draft.name?.toLowerCase() === "report writer").length, 1);
  assert.deepEqual(out.notes, ["check HR tools"]);
});

test("company pre-fill: one field per question, 'unknown' is left blank, hidden answers dropped", () => {
  const q = bundle.applicability;
  const format = betaZodOutputFormat(companySchema(q));
  assert.equal(format.type, "json_schema");
  assert.match(companyPrompt(q), /co\.establishedInEU/);
  const out = sanitiseCompany(
    {
      answers: {
        "co.establishedInEU": "yes", "co.size": "huge", "co.sector": ["education", "nope"], "ai.builds": "no",
        "ai.placesOnEUMarket": "yes", "ai.uses": "unknown", "co.sectorDetail": "  EdTech  ",
      },
      gaps: [],
    },
    q,
  );
  assert.equal(out.answers["co.establishedInEU"], true);
  assert.equal("co.size" in out.answers, false);
  assert.deepEqual(out.answers["co.sector"], ["education"]);
  assert.equal(out.answers["ai.builds"], false);
  // Asked only when the company builds AI: dropped.
  assert.equal("ai.placesOnEUMarket" in out.answers, false);
  assert.equal("ai.uses" in out.answers, false);
  assert.equal(out.answers["co.sectorDetail"], "EdTech");
});

test("site crawl keeps only same-site page links", () => {
  const links = sameSiteLinks(
    '<a href="/products">P</a><a href="https://www.example.com/about#team">A</a><a href="https://other.com/x">X</a><a href="/deck.pdf">D</a><a href="mailto:a@b.c">M</a><a href="#top">T</a>',
    new URL("https://example.com/"),
  );
  assert.deepEqual(links, ["https://example.com/products", "https://www.example.com/about"]);
});
