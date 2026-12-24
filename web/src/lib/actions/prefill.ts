"use server";

import { getCtx, type Ctx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { ForbiddenError, requireClient } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { systemFormFacts } from "@/lib/content/facts";
import { audit } from "@/lib/services/audit";
import { ValidationError } from "@/lib/services/classification";
import { aiActApplies, importSystems } from "@/lib/services/inventory";
import { fetchPublicPage, fetchSite, type FetchedPage } from "@/lib/prefill/fetch-page";
import { formOptions, type SystemDraft } from "@/lib/prefill/draft";
import { answersFromMaterial, discoverFromSite, draftFromMaterial, type PrefillMaterial } from "@/lib/prefill/claude";
import type { DiscoveredSystem } from "@/lib/prefill/discover";
import { MAX_ROWS, sanitizeInput } from "@/lib/import/systems-sheet";
import type { Answers } from "@/lib/content/types";
import { actor, run, str } from "./run";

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
/** A cap on calls per organisation (all pre-fills together), against runaway cost or abuse. */
const HOURLY_LIMIT = 30;
const PREFILL_ACTIONS = ["system.prefill", "system.discover", "company.prefill"];

type Gathered = { material: PrefillMaterial & { pages?: FetchedPage[] }; sources: string[] };

/** Reads the form's web address, pasted text and PDF; checks the hourly cap. Network work runs outside any transaction. */
async function gather(ctx: Ctx, clientId: string, form: FormData, values: { url: string; notes: string }, site: false | number) {
  const file = form.get("file");
  const pdf = file instanceof File && file.size > 0 ? file : null;
  if (!values.url && !values.notes && !pdf) throw new ValidationError("Give a web address, paste some text or upload a PDF.");
  if (pdf && pdf.size > MAX_PDF) throw new ValidationError("The PDF is larger than 4 MB. Upload a shorter extract.");

  const client = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    const recent = await tx.auditEvent.count({
      where: { organizationId: ctx.orgId, action: { in: PREFILL_ACTIONS }, at: { gt: new Date(Date.now() - 3600_000) } },
    });
    if (recent >= HOURLY_LIMIT) throw new ValidationError("The pre-fill was used many times in the last hour. Try again later, or fill in the form yourself.");
    return client;
  });

  const g: Gathered = { material: {}, sources: [] };
  if (values.url) {
    if (site) {
      g.material.pages = await fetchSite(values.url, site);
      g.sources.push(...g.material.pages.map((p) => p.url));
    } else {
      g.material.page = await fetchPublicPage(values.url);
      g.sources.push(g.material.page.url);
    }
  }
  if (values.notes) {
    g.material.notes = values.notes;
    g.sources.push("the text you pasted");
  }
  if (pdf) {
    const bytes = Buffer.from(await pdf.arrayBuffer());
    if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") throw new ValidationError("The file is not a PDF.");
    g.material.pdf = { name: pdf.name.slice(0, 120) || "document.pdf", base64: bytes.toString("base64") };
    g.sources.push(g.material.pdf.name);
  }
  return { client, ...g };
}

const valuesOf = (form: FormData) => ({ url: str(form, "url"), notes: str(form, "notes").slice(0, MAX_NOTES) });

function asState<T extends { error?: string; values?: { url: string; notes: string } }>(e: unknown, values: { url: string; notes: string }): T {
  if (e instanceof ValidationError || e instanceof ForbiddenError) return { error: e.message, values } as T;
  throw e;
}

/**
 * Optional pre-fill of the "Add an AI system" form from the client's website
 * or materials (feedback 2.10). It only proposes values: nothing is saved
 * here, the person checks the form and saves it as usual.
 */
export async function prefillSystemAction(clientId: string, _prev: PrefillState, form: FormData): Promise<PrefillState> {
  const values = valuesOf(form);
  try {
    const ctx = await getCtx();
    const { client, material, sources } = await gather(ctx, clientId, form, values, false);
    const options = formOptions(await withTenant(ctx, async (tx) => (await getCurrentContent(tx)).classification));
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
    return asState<PrefillState>(e, values);
  }
}

// ── Discover systems from a website ─────────────────────────────────────

export type DiscoverState = {
  runId?: number;
  systems?: DiscoveredSystem[];
  notes?: string[];
  sources?: string[];
  error?: string;
  values?: { url: string; notes: string };
};

/** Reads up to six pages of the site (and any material) and lists the AI systems they point to. Nothing is saved. */
export async function discoverSystemsAction(clientId: string, _prev: DiscoverState, form: FormData): Promise<DiscoverState> {
  const values = valuesOf(form);
  try {
    const ctx = await getCtx();
    const { client, material, sources } = await gather(ctx, clientId, form, values, 6);
    if (!aiActApplies(client)) throw new ValidationError("Complete the applicability check first: the inventory opens once the AI Act applies.");
    const options = formOptions(await withTenant(ctx, async (tx) => (await getCurrentContent(tx)).classification));
    const result = await discoverFromSite({ ...material, pages: material.pages ?? [] }, options);
    await withTenant(ctx, (tx) =>
      audit(tx, actor(ctx), {
        entityType: "client",
        entityId: client.id,
        action: "system.discover",
        after: { sources, model: result.model, requestId: result.requestId, proposed: result.systems.map((s) => s.draft.name), notes: result.notes },
      }),
    );
    if (!result.systems.length) {
      return { error: "No AI systems were found in this material. Add them one by one, or import a list.", values, notes: result.notes };
    }
    return { runId: Date.now(), systems: result.systems, notes: result.notes, sources, values };
  } catch (e) {
    return asState<DiscoverState>(e, values);
  }
}

/** Saves the systems the person kept, as records to complete (nothing about the owner is ever proposed). */
export async function addDiscoveredAction(clientId: string, form: FormData) {
  const ctx = await getCtx();
  await run(`/clients/${clientId}/systems/discover`, async () => {
    let payload: unknown;
    try {
      payload = JSON.parse(str(form, "payload"));
    } catch {
      throw new ValidationError("The list could not be read. Run the search again.");
    }
    const all = Array.isArray(payload) ? payload.slice(0, MAX_ROWS) : [];
    const keep = new Set(form.getAll("include").map((v) => Number(v)));
    const source = str(form, "source").slice(0, 200) || "website";
    const created = await withTenant(ctx, async (tx) => {
      const client = await requireClient(tx, ctx, clientId);
      const facts = systemFormFacts((await getCurrentContent(tx)).classification);
      const inputs = all
        .map((raw, i) => (keep.has(i) ? sanitizeInput(raw, facts) : null))
        .filter((x): x is NonNullable<typeof x> => !!x && !!x.name);
      return importSystems(tx, actor(ctx), client, inputs, `proposed from ${source}`);
    });
    return {
      to: `/clients/${clientId}/inventory`,
      notice: `${created.length} system${created.length === 1 ? "" : "s"} added as incomplete. Open each one to check it, add the owner and what is missing, then classify it.`,
    };
  });
}

// ── Pre-fill "About the company" ────────────────────────────────────────

export type CompanyPrefillState = {
  runId?: number;
  answers?: Answers;
  gaps?: string[];
  sources?: string[];
  error?: string;
  values?: { url: string; notes: string };
};

/** Proposes answers to the applicability questionnaire. Nothing is saved: the person checks them and runs the check. */
export async function prefillCompanyAction(clientId: string, _prev: CompanyPrefillState, form: FormData): Promise<CompanyPrefillState> {
  const values = valuesOf(form);
  try {
    const ctx = await getCtx();
    const { client, material, sources } = await gather(ctx, clientId, form, values, 4);
    const questionnaire = await withTenant(ctx, async (tx) => (await getCurrentContent(tx)).applicability);
    const result = await answersFromMaterial(material, questionnaire);
    await withTenant(ctx, (tx) =>
      audit(tx, actor(ctx), {
        entityType: "client",
        entityId: client.id,
        action: "company.prefill",
        after: { sources, model: result.model, requestId: result.requestId, proposed: result.answers, gaps: result.gaps },
      }),
    );
    if (!Object.keys(result.answers).length) return { error: "The material did not answer any of the questions. Fill them in yourself.", values };
    return { runId: Date.now(), answers: result.answers, gaps: result.gaps, sources, values };
  } catch (e) {
    return asState<CompanyPrefillState>(e, values);
  }
}
