// Step 4: evidence (migration evidence). Anyone with access adds files, links
// or notes; only a reviewer rates them; ratings propose the obligation's
// status; a change after assessment reopens it; another firm never sees the
// evidence or its bytes. Runs against the seeded database.

import "dotenv/config";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { withTenant, withUser } from "../src/lib/tenant";
import { ForbiddenError } from "../src/lib/authz";
import { ValidationError } from "../src/lib/services/classification";
import { getContentVersion } from "../src/lib/content/current";
import { assessObligation } from "../src/lib/services/assessment";
import {
  MAX_EVIDENCE_BYTES,
  addEvidence,
  completeness,
  proposeStatus,
  rateEvidence,
  readEvidenceFile,
  removeEvidence,
  type EvidenceActor,
} from "../src/lib/services/evidence";
import type { SystemObligation } from "../src/generated/prisma/client";

let reviewer: EvidenceActor;
let companyUser: EvidenceActor;
let lawyer: EvidenceActor;
let so: SystemObligation;
let expected: string[];
const created: string[] = [];

async function actorFor(email: string, role?: string): Promise<EvidenceActor> {
  const u = await prisma.user.findUniqueOrThrow({ where: { email } });
  const m = await withUser(u.id, (tx) => tx.membership.findFirstOrThrow({ where: { userId: u.id, ...(role ? { role: role as never } : {}) } }));
  return { userId: u.id, userName: u.name, orgId: m.organizationId, role: m.role };
}

const bundleOf = (o: SystemObligation) => withTenant(reviewer, (tx) => getContentVersion(tx, o.contentVersion));
const reload = () => withTenant(reviewer, (tx) => tx.systemObligation.findUniqueOrThrow({ where: { id: so.id } }));

before(async () => {
  reviewer = await actorFor("consultant@senecai.dev");
  companyUser = await actorFor("client@novabank.dev");
  lawyer = await actorFor("lawyer@ionescu.law", "ORG_ADMIN");
  const m = await withUser(companyUser.userId, (tx) => tx.membership.findFirstOrThrow({ where: { userId: companyUser.userId } }));
  // An active obligation of NovaBank with at least two expected items, not yet assessed.
  so = await withTenant(reviewer, async (tx) => {
    const list = await tx.systemObligation.findMany({ where: { clientId: m.clientId!, active: true, status: "NOT_ASSESSED", evidence: { none: {} } } });
    for (const o of list) {
      const b = await getContentVersion(tx, o.contentVersion);
      if ((b.obligations.find((d) => d.key === o.obligationKey)?.evidenceExpected.length ?? 0) >= 2) return o;
    }
    throw new Error("No suitable obligation in the seed");
  });
  expected = (await bundleOf(so)).obligations.find((d) => d.key === so.obligationKey)!.evidenceExpected;
});

after(async () => {
  await withTenant(reviewer, async (tx) => {
    await tx.evidenceItem.deleteMany({ where: { id: { in: created } } });
    await tx.systemObligation.update({
      where: { id: so.id },
      data: { status: "NOT_ASSESSED", statusRationale: null, assessedById: null, assessedAt: null, proposedStatus: null, needsReassessment: false },
    });
    await tx.action.deleteMany({ where: { systemObligationId: so.id } });
  });
  await prisma.$disconnect();
});

test("the proposal follows the ratings", () => {
  const two = ["A", "B"];
  assert.equal(proposeStatus(two, []), "GAP");
  assert.equal(proposeStatus(two, [{ requirement: "A", quality: null }]), "PARTIAL");
  assert.equal(proposeStatus(two, [{ requirement: "A", quality: "INSUFFICIENT" }]), "GAP");
  assert.equal(proposeStatus(two, [{ requirement: "A", quality: "SUFFICIENT" }]), "PARTIAL");
  assert.equal(proposeStatus(two, [{ requirement: "A", quality: "SUFFICIENT" }, { requirement: "B", quality: "SUFFICIENT" }]), "COMPLIANT");
  assert.deepEqual(completeness(two, [{ requirement: "A", quality: "PARTIAL" }, { requirement: "B", quality: "INSUFFICIENT" }]), { provided: 1, expected: 2 });
});

test("a company user adds a file; a reviewer rates it; the obligation gets a proposal", async () => {
  const bundle = await bundleOf(so);
  const bytes = new TextEncoder().encode("Logging specification v1");
  const item = await withTenant(companyUser, (tx) =>
    addEvidence(tx, companyUser, so, { requirement: expected[0], kind: "FILE", file: { name: "logging-spec.txt", bytes } }, bundle),
  );
  created.push(item.id);
  assert.equal(item.title, "logging-spec.txt");
  assert.equal((await reload()).proposedStatus, "PARTIAL");

  const file = await withTenant(reviewer, (tx) => readEvidenceFile(tx, so.clientId, item.id));
  assert.equal(new TextDecoder().decode(file!.bytes), "Logging specification v1");

  await assert.rejects(withTenant(companyUser, (tx) => rateEvidence(tx, companyUser, so.clientId, item.id, "SUFFICIENT", "", bundle)), ForbiddenError);
  await assert.rejects(withTenant(reviewer, (tx) => rateEvidence(tx, reviewer, so.clientId, item.id, "PARTIAL", "", bundle)), /what is missing/);
  await withTenant(reviewer, (tx) => rateEvidence(tx, reviewer, so.clientId, item.id, "SUFFICIENT", "", bundle));

  for (const r of expected.slice(1)) {
    const n = await withTenant(companyUser, (tx) =>
      addEvidence(tx, companyUser, so, { requirement: r, kind: "NOTE", title: "How we do it", note: "Described in the operations manual, section 4." }, bundle),
    );
    created.push(n.id);
    await withTenant(reviewer, (tx) => rateEvidence(tx, reviewer, so.clientId, n.id, "SUFFICIENT", "", bundle));
  }
  assert.equal((await reload()).proposedStatus, "COMPLIANT");
});

test("a change to the evidence after assessment reopens it", async () => {
  const bundle = await bundleOf(so);
  const current = await reload();
  await withTenant(reviewer, (tx) => assessObligation(tx, reviewer, current, "COMPLIANT", "All expected evidence is on file and rated sufficient.", bundle));
  assert.equal((await reload()).needsReassessment, false);
  const link = await withTenant(companyUser, (tx) =>
    addEvidence(tx, companyUser, so, { requirement: "Other", kind: "LINK", url: "https://intranet.example.com/policy" }, bundle),
  );
  created.push(link.id);
  assert.equal((await reload()).needsReassessment, true);
});

test("evidence is checked: expected item, file type and size, link, note", async () => {
  const bundle = await bundleOf(so);
  const add = (input: Parameters<typeof addEvidence>[3]) => withTenant(companyUser, (tx) => addEvidence(tx, companyUser, so, input, bundle));
  await assert.rejects(add({ requirement: "Not an expected item", kind: "NOTE", title: "x", note: "long enough note for the check here" }), ValidationError);
  await assert.rejects(add({ requirement: expected[0], kind: "FILE", file: { name: "run.exe", bytes: new Uint8Array([1]) } }), /not accepted/);
  await assert.rejects(add({ requirement: expected[0], kind: "FILE", file: { name: "big.pdf", bytes: new Uint8Array(MAX_EVIDENCE_BYTES + 1) } }), /4 MB/);
  await assert.rejects(add({ requirement: expected[0], kind: "LINK", url: "javascript:alert(1)" }), /web address/);
  await assert.rejects(add({ requirement: expected[0], kind: "NOTE", title: "x", note: "too short" }), /sentence/);
});

test("only the person who added it, or a reviewer, removes evidence", async () => {
  const bundle = await bundleOf(so);
  const item = await withTenant(reviewer, (tx) =>
    addEvidence(tx, reviewer, so, { requirement: expected[0], kind: "NOTE", title: "Reviewer note", note: "Checked on site with the head of IT." }, bundle),
  );
  created.push(item.id);
  await assert.rejects(withTenant(companyUser, (tx) => removeEvidence(tx, companyUser, so.clientId, item.id, bundle)), ForbiddenError);
  await withTenant(reviewer, (tx) => removeEvidence(tx, reviewer, so.clientId, item.id, bundle));
  assert.equal(await withTenant(reviewer, (tx) => tx.evidenceItem.count({ where: { id: item.id } })), 0);
});

test("another firm sees neither the evidence nor its file", async () => {
  await withTenant(lawyer, async (tx) => {
    assert.equal(await tx.evidenceItem.count({ where: { id: { in: created } } }), 0);
    assert.equal(await tx.evidenceFile.count({ where: { evidenceId: { in: created } } }), 0);
    assert.equal(await readEvidenceFile(tx, so.clientId, created[0]), null);
    assert.equal((await tx.evidenceItem.updateMany({ where: { id: { in: created } }, data: { quality: "SUFFICIENT" } })).count, 0);
  });
});
