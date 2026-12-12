// Renaming and deleting a client (decided 12 Dec 2026), exercised through
// the services against the seeded database. Each test runs in a transaction
// that is rolled back.
//
// Run: npm test

import "dotenv/config";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { withTenant, withUser, type Tx } from "../src/lib/tenant";
import { ValidationError } from "../src/lib/services/classification";
import { deleteClient, renameClient } from "../src/lib/services/clients";
import type { Actor } from "../src/lib/services/audit";
import type { Client } from "../src/generated/prisma/client";

class Rollback extends Error {}

async function scenario(fn: (tx: Tx, admin: Actor, client: Client) => Promise<void>) {
  const admin = await prisma.user.findFirstOrThrow({ where: { email: "admin@senecai.dev" } });
  const { organizationId: orgId } = await withUser(admin.id, (tx) => tx.membership.findFirstOrThrow({ where: { userId: admin.id } }));
  await assert.rejects(
    withTenant({ userId: admin.id, orgId }, async (tx) => {
      const client = await tx.client.findFirstOrThrow({ where: { name: "NovaBank Retail SRL" } });
      await fn(tx, { userId: admin.id, userName: admin.name, orgId }, client);
      throw new Rollback();
    }),
    Rollback,
  );
}

after(() => prisma.$disconnect());

test("renaming a client changes its name and records the old and new name", async () => {
  await scenario(async (tx, admin, client) => {
    const updated = await renameClient(tx, admin, client, "  NovaBank   Retail S.A. ");
    assert.equal(updated.name, "NovaBank Retail S.A.");
    const event = await tx.auditEvent.findFirstOrThrow({ where: { entityId: client.id, action: "client.renamed" } });
    assert.deepEqual(event.before, { name: "NovaBank Retail SRL" });
    assert.deepEqual(event.after, { name: "NovaBank Retail S.A." });
    await assert.rejects(renameClient(tx, admin, updated, ""), ValidationError);
    await assert.rejects(renameClient(tx, admin, updated, "NovaBank Retail S.A."), ValidationError);
  });
});

test("deleting a client needs its exact name", async () => {
  await scenario(async (tx, admin, client) => {
    await assert.rejects(deleteClient(tx, admin, client, "NovaBank"), ValidationError);
    assert.ok(await tx.client.findUnique({ where: { id: client.id } }));
  });
});

test("deleting a client removes all its data and its audit trail, leaving one minimal entry", async () => {
  await scenario(async (tx, admin, client) => {
    const where = { clientId: client.id };
    const systemIds = (await tx.aiSystem.findMany({ where, select: { id: true } })).map((s) => s.id);
    const documentIds = (await tx.document.findMany({ where, select: { id: true } })).map((d) => d.id);
    assert.ok(systemIds.length > 0 && documentIds.length > 0, "the seeded client has systems and documents");
    const otherClient = await tx.client.findFirst({ where: { id: { not: client.id } } });
    const unrelated = { entityType: { in: ["Organization", "User", "DemoRequest"] } };
    await tx.auditEvent.create({ data: { organizationId: admin.orgId, actorId: admin.userId, actorName: admin.userName, entityType: "Organization", entityId: admin.orgId, action: "test.unrelated" } });
    const unrelatedBefore = await tx.auditEvent.count({ where: unrelated });

    await deleteClient(tx, admin, client, "NovaBank Retail SRL");

    assert.equal(await tx.client.findUnique({ where: { id: client.id } }), null);
    assert.equal(await tx.aiSystem.count({ where: { id: { in: systemIds } } }), 0);
    assert.equal(await tx.document.count({ where: { id: { in: documentIds } } }), 0);
    assert.equal(await tx.documentFile.count({ where: { documentId: { in: documentIds } } }), 0);
    assert.equal(await tx.systemObligation.count({ where }), 0);
    assert.equal(await tx.membership.count({ where }), 0);
    // Nothing about the client's records is left in the log, except the deletion itself.
    assert.equal(await tx.auditEvent.count({ where: { entityId: { in: [...systemIds, ...documentIds] } } }), 0);
    const left = await tx.auditEvent.findMany({ where: { entityId: client.id } });
    assert.deepEqual(left.map((e) => [e.action, e.after]), [["client.deleted", { name: "NovaBank Retail SRL" }]]);
    // Other clients and their entries are untouched.
    if (otherClient) assert.ok(await tx.client.findUnique({ where: { id: otherClient.id } }));
    assert.equal(await tx.auditEvent.count({ where: unrelated }), unrelatedBefore);
    // Outside the deletion the log stays append-only and documents stay immutable.
    await assert.rejects(tx.auditEvent.deleteMany({ where: { action: "client.deleted" } }), /append-only/);
  });
});
