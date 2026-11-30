"use server";

import { getCtx, type Ctx } from "@/lib/session";
import { withTenant, type Tx } from "@/lib/tenant";
import { requireClient, requireSystem } from "@/lib/authz";
import { getContentVersion } from "@/lib/content/current";
import { ValidationError } from "@/lib/services/classification";
import { addEvidence, rateEvidence, removeEvidence, type EvidenceActor } from "@/lib/services/evidence";
import type { EvidenceKind, EvidenceQuality } from "@/generated/prisma/enums";
import { actor, run, str } from "./run";

const evidenceActor = (ctx: Ctx): EvidenceActor => ({ ...actor(ctx), role: ctx.role });

/** The obligation, checked against what this person may see ("company" = a company-level obligation). */
async function findObligation(tx: Tx, ctx: Ctx, clientId: string, systemId: string, obligationId: string) {
  if (systemId === "company") {
    const client = await requireClient(tx, ctx, clientId);
    return tx.systemObligation.findFirstOrThrow({ where: { id: obligationId, clientId: client.id, systemId: null } });
  }
  await requireSystem(tx, ctx, clientId, systemId);
  return tx.systemObligation.findFirstOrThrow({ where: { id: obligationId, systemId } });
}

const obligationPath = (clientId: string, systemId: string, obligationId: string) =>
  `/clients/${clientId}/systems/${systemId}/obligations/${obligationId}#evidence`;

export async function addEvidenceAction(clientId: string, systemId: string, obligationId: string, form: FormData) {
  const ctx = await getCtx();
  await run(obligationPath(clientId, systemId, obligationId), async () => {
    const kind = str(form, "kind") as EvidenceKind;
    if (!["FILE", "LINK", "NOTE"].includes(kind)) throw new ValidationError("Choose a file, a link or a note.");
    const upload = form.get("file");
    const file =
      kind === "FILE" && upload instanceof File && upload.size > 0
        ? { name: upload.name, bytes: new Uint8Array(await upload.arrayBuffer()) }
        : null;
    await withTenant(ctx, async (tx) => {
      const so = await findObligation(tx, ctx, clientId, systemId, obligationId);
      const bundle = await getContentVersion(tx, so.contentVersion);
      await addEvidence(
        tx,
        evidenceActor(ctx),
        so,
        { requirement: str(form, "requirement"), kind, title: str(form, "title"), url: str(form, "url"), note: str(form, "note"), file },
        bundle,
      );
    });
    return { notice: "Evidence added. A reviewer will rate it." };
  });
}

export async function rateEvidenceAction(clientId: string, systemId: string, obligationId: string, itemId: string, form: FormData) {
  const ctx = await getCtx();
  await run(obligationPath(clientId, systemId, obligationId), async () => {
    await withTenant(ctx, async (tx) => {
      const so = await findObligation(tx, ctx, clientId, systemId, obligationId);
      const bundle = await getContentVersion(tx, so.contentVersion);
      await rateEvidence(tx, evidenceActor(ctx), clientId, itemId, str(form, "quality") as EvidenceQuality, str(form, "comment"), bundle);
    });
    return { notice: "Rating saved." };
  });
}

export async function removeEvidenceAction(clientId: string, systemId: string, obligationId: string, itemId: string) {
  const ctx = await getCtx();
  await run(obligationPath(clientId, systemId, obligationId), async () => {
    await withTenant(ctx, async (tx) => {
      const so = await findObligation(tx, ctx, clientId, systemId, obligationId);
      const bundle = await getContentVersion(tx, so.contentVersion);
      await removeEvidence(tx, evidenceActor(ctx), clientId, itemId, bundle);
    });
    return { notice: "Evidence removed. The audit log keeps a record of it." };
  });
}
