"use server";

import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { ForbiddenError, requireClient } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { audit } from "@/lib/services/audit";
import { ValidationError } from "@/lib/services/classification";
import { fetchPublicPage } from "@/lib/prefill/fetch-page";
import { formOptions, type SystemDraft } from "@/lib/prefill/draft";
import { draftFromMaterial, type PrefillMaterial } from "@/lib/prefill/claude";
import { actor, str } from "./run";

export type PrefillState = {
  /** Changes on every successful run, so the form below re-renders with the new values. */
  runId?: number;
  draft?: SystemDraft;
  gaps?: string[];
  sources?: string[];
  error?: string;
  /** What the person typed, kept after an error. */
  values?: { url: string; notes: string };
};

const MAX_NOTES = 30_000;
const MAX_PDF = 4 * 1024 * 1024;
/** A cap on calls per organisation, against runaway cost or abuse. */
const HOURLY_LIMIT = 30;

/**
 * Optional pre-fill of the "Add an AI system" form from the client's website
 * or materials (feedback 2.10). It only proposes values: nothing is saved
 * here, the person checks the form and saves it as usual.
 */
export async function prefillSystemAction(clientId: string, _prev: PrefillState, form: FormData): Promise<PrefillState> {
  const values = { url: str(form, "url"), notes: str(form, "notes").slice(0, MAX_NOTES) };
  try {
    const ctx = await getCtx();
    const file = form.get("file");
    const pdf = file instanceof File && file.size > 0 ? file : null;
    if (!values.url && !values.notes && !pdf) throw new ValidationError("Give a web address, paste some text or upload a PDF.");
    if (pdf && pdf.size > MAX_PDF) throw new ValidationError("The PDF is larger than 4 MB. Upload a shorter extract.");

    const { client, options } = await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      const recent = await tx.auditEvent.count({
        where: { organizationId: ctx.orgId, action: "system.prefill", at: { gt: new Date(Date.now() - 3600_000) } },
      });
      if (recent >= HOURLY_LIMIT) throw new ValidationError("The pre-fill was used many times in the last hour. Try again later, or fill in the form yourself.");
      return { client, options: formOptions((await getCurrentContent(tx)).classification) };
    });

    // Network work runs outside the database transaction.
    const material: PrefillMaterial = {};
    const sources: string[] = [];
    if (values.url) {
      material.page = await fetchPublicPage(values.url);
      sources.push(material.page.url);
    }
    if (values.notes) {
      material.notes = values.notes;
      sources.push("the text you pasted");
    }
    if (pdf) {
      const bytes = Buffer.from(await pdf.arrayBuffer());
      if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") throw new ValidationError("The file is not a PDF.");
      material.pdf = { name: pdf.name.slice(0, 120) || "document.pdf", base64: bytes.toString("base64") };
      sources.push(material.pdf.name);
    }

    const result = await draftFromMaterial(material, options);

    await withTenant(ctx, (tx) =>
      audit(tx, actor(ctx), {
        entityType: "client",
        entityId: client.id,
        action: "system.prefill",
        after: { sources, model: result.model, requestId: result.requestId, proposed: result.draft, gaps: result.gaps },
      }),
    );

    if (!result.filled) return { error: "The material did not describe an AI system we could recognise. Fill in the form yourself.", values };
    return { runId: Date.now(), draft: result.draft, gaps: result.gaps, sources, values };
  } catch (e) {
    if (e instanceof ValidationError || e instanceof ForbiddenError) return { error: e.message, values };
    throw e;
  }
}
