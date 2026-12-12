// Self-assessment by the company (decided 12 Dec 2026) and the "where did I
// leave off?" progress tracker, exercised through the services against the
// seeded database. Each test runs in a transaction that is rolled back.
//
// Run: npm test

import "dotenv/config";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { withTenant, withUser, type Tx } from "../src/lib/tenant";
import { loadBundleFromDisk } from "../src/lib/content/load";
import { ValidationError } from "../src/lib/services/classification";
import { assessObligation } from "../src/lib/services/assessment";
import { buildSnapshot, inputHash, loadClientRecord } from "../src/lib/documents/snapshot";
import {
  generateDocument,
  openPoints,
  renderSelfAssessment,
  selfAssessmentIsCurrent,
  transitionDocument,
  type DocActor,
} from "../src/lib/services/documents";
import { loadProgress } from "../src/lib/services/progress";

const bundle = loadBundleFromDisk();
class Rollback extends Error {}

type Actors = { reviewer: DocActor; companyUser: DocActor; clientId: string };

async function scenario(fn: (tx: Tx, a: Actors) => Promise<void>) {
  const users = await prisma.user.findMany({ where: { email: { in: ["admin@senecai.dev", "consultant@senecai.dev", "client@novabank.dev"] } } });
  const by = (email: string) => users.find((u) => u.email === email)!;
  const admin = by("admin@senecai.dev");
  const { organizationId: orgId } = await withUser(admin.id, (tx) => tx.membership.findFirstOrThrow({ where: { userId: admin.id } }));
  const as = (email: string, role: DocActor["role"]): DocActor => ({ userId: by(email).id, userName: by(email).name, orgId, role });
  await assert.rejects(
    withTenant({ userId: admin.id, orgId }, async (tx) => {
      const client = await tx.client.findFirstOrThrow({ where: { name: "NovaBank Retail SRL" } });
      await fn(tx, { reviewer: as("consultant@senecai.dev", "REVIEWER"), companyUser: as("client@novabank.dev", "COMPANY_USER"), clientId: client.id });
      throw new Rollback();
    }),
    Rollback,
  );
}

const openObligation = (tx: Tx, clientId: string) =>
  tx.systemObligation.findFirstOrThrow({ where: { clientId, active: true, systemId: { not: null }, status: "NOT_ASSESSED" } });

after(() => prisma.$disconnect());

test("a company user's assessment is a self-assessment: flagged, audited, on the roadmap; a reviewer's assessment confirms it", async () => {
  await scenario(async (tx, a) => {
    const so = await openObligation(tx, a.clientId);
    await assert.rejects(assessObligation(tx, a.companyUser, so, "COMPLIANT", "ok", bundle, { selfAssessment: true }), ValidationError, "compliant still needs a rationale");

    const self = await assessObligation(tx, a.companyUser, so, "GAP", "We have not started on this.", bundle, { selfAssessment: true });
    assert.equal(self.selfAssessed, true);
    assert.equal(self.assessedById, a.companyUser.userId);
    assert.equal(await tx.action.count({ where: { systemObligationId: so.id } }), 1, "a self-assessed gap opens a roadmap action");
    const event = await tx.auditEvent.findFirstOrThrow({ where: { entityId: so.id }, orderBy: { at: "desc" } });
    assert.equal(event.action, "obligation.selfAssessed");

    const confirmed = await assessObligation(tx, a.reviewer, self, "GAP", "Confirmed in the interview: no process yet.", bundle);
    assert.equal(confirmed.selfAssessed, false);
    assert.equal(confirmed.assessedById, a.reviewer.userId);
  });
});

test("self-assessed obligations are open points: a reviewer cannot approve a gap assessment until they are confirmed", async () => {
  await scenario(async (tx, a) => {
    const all = await tx.systemObligation.findMany({ where: { clientId: a.clientId, active: true } });
    for (const so of all) await assessObligation(tx, a.reviewer, so, "PARTIAL", "Partly in place.", bundle);
    const so = all.find((o) => o.systemId)!;
    await assessObligation(tx, a.companyUser, await tx.systemObligation.findUniqueOrThrow({ where: { id: so.id } }), "COMPLIANT", "The policy was adopted by the board in November.", bundle, { selfAssessment: true });

    const rec = await loadClientRecord(tx, a.clientId);
    const points = openPoints(buildSnapshot(rec, "GAP_ASSESSMENT"));
    assert.ok(points.some((p) => p.includes("self-assessed")), points.join(" | "));

    const doc = await generateDocument(tx, a.reviewer, a.clientId, "GAP_ASSESSMENT");
    await transitionDocument(tx, a.reviewer, a.clientId, doc.id, "submit");
    await assert.rejects(transitionDocument(tx, a.reviewer, a.clientId, doc.id, "approve"), /self-assessed/);
  });
});

test("the self-assessed flag is left out of snapshots when false, so existing documents keep their hash", async () => {
  await scenario(async (tx, a) => {
    // Start from reviewer assessments only, whatever earlier use left behind.
    await tx.systemObligation.updateMany({ where: { clientId: a.clientId }, data: { selfAssessed: false } });
    const before = inputHash(buildSnapshot(await loadClientRecord(tx, a.clientId), "GAP_ASSESSMENT"));
    const snap = buildSnapshot(await loadClientRecord(tx, a.clientId), "GAP_ASSESSMENT");
    for (const o of snap.systems.flatMap((s) => s.obligations)) assert.equal("selfAssessed" in o, false);

    const so = await openObligation(tx, a.clientId);
    await assessObligation(tx, a.companyUser, so, "GAP", "Not started.", bundle, { selfAssessment: true });
    const after = buildSnapshot(await loadClientRecord(tx, a.clientId), "GAP_ASSESSMENT");
    assert.notEqual(inputHash(after), before);
    assert.equal(after.systems.flatMap((s) => s.obligations).filter((o) => o.selfAssessed).length, 1);
    // The obligation mapping prints no assessment, so a self-assessment does not change it.
    const mapping = buildSnapshot(await loadClientRecord(tx, a.clientId), "OBLIGATIONS");
    assert.ok(mapping.systems.flatMap((s) => s.obligations).every((o) => !("selfAssessed" in o)));
  });
});

test("a company user downloads a self-assessment PDF: rendered on demand, nothing stored, audited, current until the record changes", async () => {
  await scenario(async (tx, a) => {
    const documentsBefore = await tx.document.count({ where: { clientId: a.clientId } });
    // Whatever was downloaded before, a change now makes it out of date.
    await assessObligation(tx, a.companyUser, await openObligation(tx, a.clientId), "PARTIAL", "Some of it is in place.", bundle, { selfAssessment: true });
    assert.equal(await selfAssessmentIsCurrent(tx, a.clientId), false);

    const { bytes } = await renderSelfAssessment(tx, a.companyUser, a.clientId);
    assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
    assert.ok(bytes.byteLength > 10_000);
    assert.equal(await tx.document.count({ where: { clientId: a.clientId } }), documentsBefore, "not a document version");
    const event = await tx.auditEvent.findFirstOrThrow({ where: { entityId: a.clientId, action: "selfAssessment.generated" }, orderBy: { at: "desc" } });
    assert.equal(event.actorId, a.companyUser.userId);
    assert.equal(await selfAssessmentIsCurrent(tx, a.clientId), true);

    await assessObligation(tx, a.companyUser, await openObligation(tx, a.clientId), "GAP", "Not started.", bundle, { selfAssessment: true });
    assert.equal(await selfAssessmentIsCurrent(tx, a.clientId), false, "an assessment after the download makes it out of date");
  });
});

test("progress points to the first open item and treats self-assessments differently for company users and reviewers", async () => {
  await scenario(async (tx, a) => {
    const start = await loadProgress(tx, a.clientId, false);
    assert.deepEqual(start.steps.map((s) => s.id), ["company", "systems", "records", "classification", "assessment", "roadmap", "report"]);
    assert.ok(start.current, "NovaBank has open work");
    assert.ok(start.current!.next?.href.startsWith(`/clients/${a.clientId}/`));
    for (const s of start.steps.slice(0, start.steps.indexOf(start.current!))) assert.equal(s.status, "done");

    // Get past classification for both views: drop the one unclassified demo
    // system, confirm the rest.
    await tx.aiSystem.deleteMany({ where: { clientId: a.clientId, classifications: { none: {} } } });
    for (const c of await tx.classification.findMany({ where: { system: { clientId: a.clientId }, isCurrent: true, status: "PRELIMINARY" } })) {
      await tx.classification.update({ where: { id: c.id }, data: { status: "CONFIRMED", reviewedById: a.reviewer.userId, reviewedAt: new Date() } });
    }
    await tx.aiSystem.updateMany({ where: { clientId: a.clientId }, data: { classificationStale: false } });

    // The company self-assesses everything as a gap.
    for (const so of await tx.systemObligation.findMany({ where: { clientId: a.clientId, active: true } })) {
      await assessObligation(tx, a.companyUser, so, "GAP", "Not in place yet.", bundle, { selfAssessment: true });
    }
    const company = await loadProgress(tx, a.clientId, false);
    const reviewer = await loadProgress(tx, a.clientId, true);
    const step = (p: typeof company, id: string) => p.steps.find((s) => s.id === id)!;
    assert.equal(step(company, "classification").status, "done");
    assert.equal(step(company, "assessment").status, "done", "self-assessed obligations are done for the company");
    assert.equal(company.current?.id, "roadmap", "next: owners and deadlines for the new actions");
    assert.match(company.current!.next!.href, /\/roadmap#/);
    assert.notEqual(step(reviewer, "assessment").status, "done", "a reviewer still has to confirm them");
    assert.match(step(reviewer, "assessment").next!.label, /Confirm the self-assessment/);

    // Owners and deadlines on every action, then the report is what is left.
    await tx.action.updateMany({ where: { clientId: a.clientId }, data: { ownerName: "Ana Pop", dueDate: new Date("2027-06-30") } });
    const ready = await loadProgress(tx, a.clientId, false);
    assert.equal(ready.current?.id, "report");
    assert.equal(ready.current!.next!.href, `/clients/${a.clientId}/documents/self-assessment`);
    await renderSelfAssessment(tx, a.companyUser, a.clientId);
    const finished = await loadProgress(tx, a.clientId, false);
    assert.equal(finished.current, null);
    assert.equal(finished.completed, finished.steps.length);
  });
});
