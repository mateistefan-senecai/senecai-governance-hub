// Renaming and deleting a client (decided 12 Dec 2026). Both are for an
// organisation admin only.
//
// Deleting removes every record of the client: its systems, classifications,
// obligations, evidence and files, actions, enquiries, documents and their
// PDFs, invitations, memberships and notifications (foreign keys cascade from
// Client). The audit entries about those records go too, so no client data
// survives in the log; one minimal entry remains: which client (its name),
// who deleted it and when. Document versions and the audit log are otherwise
// immutable; the database lets them be deleted only inside a transaction that
// sets app.allow_purge (migrations row_level_security and documents).

import type { Client } from "@/generated/prisma/client";
import type { Tx } from "@/lib/tenant";
import { audit, type Actor } from "./audit";
import { ValidationError } from "./classification";

export async function renameClient(tx: Tx, actor: Actor, client: Client, name: string) {
  const next = name.trim().replace(/\s+/g, " ");
  if (!next) throw new ValidationError("Enter the company's name.");
  if (next.length > 200) throw new ValidationError("The name is too long.");
  if (next === client.name) throw new ValidationError("That is already the client's name.");
  const updated = await tx.client.update({ where: { id: client.id }, data: { name: next } });
  await audit(tx, actor, { entityType: "Client", entityId: client.id, action: "client.renamed", before: { name: client.name }, after: { name: next } });
  return updated;
}

/** The ids of every record of the client that the audit log can refer to. */
async function entityIds(tx: Tx, clientId: string): Promise<string[]> {
  const where = { clientId };
  const [systems, obligations, evidence, actions, enquiries, documents, invitations] = await Promise.all([
    tx.aiSystem.findMany({ where, select: { id: true } }),
    tx.systemObligation.findMany({ where, select: { id: true } }),
    tx.evidenceItem.findMany({ where, select: { id: true } }),
    tx.action.findMany({ where, select: { id: true } }),
    tx.enquiry.findMany({ where, select: { id: true } }),
    tx.document.findMany({ where, select: { id: true } }),
    tx.invitation.findMany({ where, select: { id: true } }),
  ]);
  const systemIds = systems.map((s) => s.id);
  const [classifications, vendorDocs] = await Promise.all([
    tx.classification.findMany({ where: { systemId: { in: systemIds } }, select: { id: true } }),
    tx.vendorDocument.findMany({ where: { systemId: { in: systemIds } }, select: { id: true } }),
  ]);
  return [clientId, ...[systems, obligations, evidence, actions, enquiries, documents, invitations, classifications, vendorDocs].flat().map((r) => r.id)];
}

/** Permanently deletes the client and all its data. `confirmName` must match its name exactly. */
export async function deleteClient(tx: Tx, actor: Actor, client: Client, confirmName: string) {
  if (confirmName.trim() !== client.name) throw new ValidationError(`Type the client's name exactly (${client.name}) to delete it.`);
  const ids = await entityIds(tx, client.id);
  await tx.$executeRaw`SELECT set_config('app.allow_purge', 'on', true)`;
  await tx.auditEvent.deleteMany({ where: { organizationId: client.organizationId, entityId: { in: ids } } });
  await tx.client.delete({ where: { id: client.id } });
  await tx.$executeRaw`SELECT set_config('app.allow_purge', 'off', true)`;
  await audit(tx, actor, { entityType: "Client", entityId: client.id, action: "client.deleted", after: { name: client.name } });
}
