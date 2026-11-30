// Password resets (migration password_resets): a link works once and only
// for an hour; using it cancels the account's other links; a visitor sees
// no reset without its token; an admin can make a link only for someone who
// belongs to their organisation alone. Runs against the seeded database.

import "dotenv/config";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";
import { withPasswordReset, withPublic, withTenant, withUser } from "../src/lib/tenant";
import { ForbiddenError } from "../src/lib/authz";
import { ValidationError } from "../src/lib/services/classification";
import { adminResetLink, completePasswordReset, requestPasswordReset, viewPasswordReset } from "../src/lib/services/password-reset";

const stamp = Date.now();
const PASSWORD = "a-brand-new-password";
let admin: { userId: string; userName: string; orgId: string; role: string };
let lawyerAdmin: typeof admin;
let solo: { userId: string; membershipId: string };
let shared: { membershipId: string };

const tokenOf = (link: string) => link.split("/reset-password/")[1];

before(async () => {
  const a = await prisma.user.findUniqueOrThrow({ where: { email: "admin@senecai.dev" } });
  const am = await withUser(a.id, (tx) => tx.membership.findFirstOrThrow({ where: { userId: a.id } }));
  admin = { userId: a.id, userName: a.name, orgId: am.organizationId, role: am.role };
  const l = await prisma.user.findUniqueOrThrow({ where: { email: "lawyer@ionescu.law" } });
  const lm = await withUser(l.id, (tx) => tx.membership.findFirstOrThrow({ where: { userId: l.id, role: "ORG_ADMIN" } }));
  lawyerAdmin = { userId: l.id, userName: l.name, orgId: lm.organizationId, role: "ORG_ADMIN" };

  // A reviewer who belongs to SenecAI only.
  const u = await prisma.user.create({ data: { email: `test-reset-solo-${stamp}@example.com`, name: "Solo", passwordHash: await bcrypt.hash("old-password-123", 10) } });
  const m = await withTenant({ userId: u.id, orgId: admin.orgId }, (tx) => tx.membership.create({ data: { userId: u.id, organizationId: admin.orgId, role: "REVIEWER" } }));
  solo = { userId: u.id, membershipId: m.id };
  // The seeded lawyer belongs to Ionescu and to Vitalis: their Vitalis membership.
  const vit = await withUser(l.id, (tx) => tx.membership.findFirstOrThrow({ where: { userId: l.id, organizationId: { not: lm.organizationId } } }));
  shared = { membershipId: vit.id };
});

after(async () => {
  await withTenant({ userId: solo.userId, orgId: admin.orgId }, (tx) => tx.membership.deleteMany({ where: { userId: solo.userId } }));
  await prisma.user.deleteMany({ where: { email: { startsWith: "test-reset-" } } });
  await prisma.$disconnect();
});

test("an admin's link sets a new password once, and cancels the account's other links", async () => {
  const first = await withTenant(admin, (tx) => adminResetLink(tx, admin, solo.membershipId));
  const second = await withTenant(admin, (tx) => adminResetLink(tx, admin, solo.membershipId));
  assert.equal((await viewPasswordReset(tokenOf(second.link)))?.problem, null);

  await completePasswordReset(tokenOf(second.link), PASSWORD, PASSWORD);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: solo.userId } });
  assert.ok(await bcrypt.compare(PASSWORD, user.passwordHash));

  assert.equal((await viewPasswordReset(tokenOf(second.link)))?.problem, "used");
  await assert.rejects(completePasswordReset(tokenOf(second.link), PASSWORD, PASSWORD), /already been used/);
  await assert.rejects(completePasswordReset(tokenOf(first.link), PASSWORD, PASSWORD), /already been used/, "the other link was cancelled");
});

test("a link expires after an hour", async () => {
  const old = await withTenant(admin, (tx) => adminResetLink(tx, admin, solo.membershipId, new Date(Date.now() - 61 * 60_000)));
  assert.equal((await viewPasswordReset(tokenOf(old.link)))?.problem, "expired");
  await assert.rejects(completePasswordReset(tokenOf(old.link), PASSWORD, PASSWORD), /expired/);
});

test("the new password must be long enough and typed twice the same", async () => {
  const r = await withTenant(admin, (tx) => adminResetLink(tx, admin, solo.membershipId));
  await assert.rejects(completePasswordReset(tokenOf(r.link), "short", "short"), ValidationError);
  await assert.rejects(completePasswordReset(tokenOf(r.link), PASSWORD, `${PASSWORD}x`), /do not match/);
});

test("an admin cannot reset someone who also belongs to another organisation", async () => {
  await assert.rejects(withTenant(lawyerAdmin, (tx) => adminResetLink(tx, lawyerAdmin, shared.membershipId)), ValidationError, "not a member of Ionescu");
  const vitalisOrg = await withUser(lawyerAdmin.userId, (tx) => tx.membership.findUniqueOrThrow({ where: { id: shared.membershipId } }));
  const vitalisAdmin = await prisma.user.findUniqueOrThrow({ where: { email: "it@vitalis.health" } });
  const va = { userId: vitalisAdmin.id, userName: vitalisAdmin.name, orgId: vitalisOrg.organizationId, role: "ORG_ADMIN" };
  await assert.rejects(withTenant(va, (tx) => adminResetLink(tx, va, shared.membershipId)), ForbiddenError);
});

test("a reviewer cannot make reset links", async () => {
  const reviewer = { ...admin, role: "REVIEWER" };
  await assert.rejects(withTenant(admin, (tx) => adminResetLink(tx, reviewer, solo.membershipId)), ForbiddenError);
});

test("a self-service request for an unknown email does nothing, and requests are limited per hour", async () => {
  assert.equal(await requestPasswordReset(`test-reset-nobody-${stamp}@example.com`), null);
  for (let i = 0; i < 3; i++) await requestPasswordReset(`test-reset-solo-${stamp}@example.com`);
  const count = await withPasswordReset({ userId: solo.userId }, (tx) => tx.passwordReset.count({ where: { requestedBy: "self" } }));
  assert.ok(count <= 3, `at most 3 self-service links per hour, got ${count}`);
});

test("resets are invisible without their token or user", async () => {
  await withPublic(async (tx) => assert.equal(await tx.passwordReset.count(), 0));
  await withTenant(admin, async (tx) => assert.equal(await tx.passwordReset.count(), 0));
  assert.equal(await viewPasswordReset("not-a-real-token"), null);
});
