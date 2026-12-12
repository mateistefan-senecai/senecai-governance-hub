"use server";

import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { assertAdmin, requireClient } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { audit } from "@/lib/services/audit";
import { ValidationError } from "@/lib/services/classification";
import { runApplicability, runOtherLaws } from "@/lib/services/inventory";
import { receivesDemoRequests } from "@/lib/services/demo-requests";
import { actor, parseAnswers, run, str } from "./run";

export async function createClient(form: FormData) {
  const ctx = await getCtx();
  await run("/clients", async () => {
    assertAdmin(ctx);
    const name = str(form, "name");
    if (!name) throw new ValidationError("Enter the company's name.");
    const client = await withTenant(ctx, async (tx) => {
      // Only SenecAI marks pilot clients.
      const pilot = str(form, "pilot") === "on" && (await receivesDemoRequests(tx, ctx.orgId));
      const c = await tx.client.create({ data: { organizationId: ctx.orgId, name, pilot } });
      await audit(tx, actor(ctx), { entityType: "Client", entityId: c.id, action: "client.created", after: { name, pilot } });
      return c;
    });
    return { to: `/clients/${client.id}/applicability`, notice: `${name} added. Start with the applicability check.` };
  });
}

export async function submitApplicability(clientId: string, form: FormData) {
  const ctx = await getCtx();
  const back = `/clients/${clientId}/applicability`;
  await run(back, async () => {
    const answers = parseAnswers(form);
    await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      await runApplicability(tx, actor(ctx), client, answers, await getCurrentContent(tx));
    });
    return { notice: "Company information saved." };
  });
}

export async function submitOtherLaws(clientId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/other-laws`, async () => {
    const answers = parseAnswers(form);
    await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      await runOtherLaws(tx, actor(ctx), client, answers, await getCurrentContent(tx));
    });
    return { notice: "Saved. The result is on the right." };
  });
}
