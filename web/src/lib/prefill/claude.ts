import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { ValidationError } from "@/lib/services/classification";
import type { z } from "zod/v4";
import type { Questionnaire } from "@/lib/content/types";
import { draftSchema, sanitiseDraft, systemPrompt, type DraftResult, type FormOptions } from "./draft";
import { discoveryPrompt, discoverySchema, sanitiseDiscovery, type DiscoveryResult } from "./discover";
import { companyPrompt, companySchema, sanitiseCompany, type CompanyDraft } from "./company";

/**
 * The Claude calls behind the pre-fills: one system's record, the systems a
 * website points to, and the "About the company" answers. A prompt holds only
 * the one client's material and the option lists; nothing from other clients
 * or tenants. Claude returns structured output that is checked
 * against the form's options again before anything is shown.
 */

export const PREFILL_MODEL = process.env.PREFILL_MODEL || "claude-opus-5-5";

export function prefillConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export type PrefillMaterial = {
  page?: { url: string; title: string | null; text: string };
  notes?: string;
  pdf?: { name: string; base64: string };
};

let client: Anthropic | null = null;

/** Material as message content: the PDF as a document block, the pages and notes in tags, then the task. */
function materialContent(material: PrefillMaterial & { pages?: { url: string; title: string | null; text: string }[] }, task: string): BetaContentBlockParam[] {
  const content: BetaContentBlockParam[] = [];
  if (material.pdf) {
    content.push({ type: "document", title: material.pdf.name, source: { type: "base64", media_type: "application/pdf", data: material.pdf.base64 } });
  }
  const parts: string[] = [];
  for (const page of [...(material.page ? [material.page] : []), ...(material.pages ?? [])]) {
    parts.push(`<web_page url="${page.url}"${page.title ? ` title="${page.title.replace(/"/g, "'")}"` : ""}>\n${page.text}\n</web_page>`);
  }
  if (material.notes) parts.push(`<notes_from_the_company>\n${material.notes}\n</notes_from_the_company>`);
  parts.push(task);
  content.push({ type: "text", text: parts.join("\n\n") });
  return content;
}

/**
 * One structured-output call. Errors become messages the person can act on;
 * the caller checks the parsed output again before showing it.
 */
async function callClaude<T extends z.ZodType>(system: string, schema: T, content: BetaContentBlockParam[]): Promise<{ parsed: z.infer<T>; model: string; requestId: string | null }> {
  if (!prefillConfigured()) throw new ValidationError("Pre-filling is not switched on for this platform yet.");
  client ??= new Anthropic({ timeout: 120_000 });
  let response;
  try {
    response = await client.beta.messages.parse({
      model: PREFILL_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      messages: [{ role: "user", content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new ValidationError("The pre-fill service is busy. Try again in a minute, or fill in the form yourself.");
    if (e instanceof Anthropic.BadRequestError || e instanceof Anthropic.ContentTooLargeError) {
      throw new ValidationError("The material could not be read (it may be too long, or the PDF may be protected). Try a shorter extract.");
    }
    if (e instanceof Anthropic.APIConnectionError) throw new ValidationError("The pre-fill service could not be reached. Try again, or fill in the form yourself.");
    if (e instanceof Anthropic.APIError) {
      console.error("prefill: Claude API error", e.status, e.message);
      throw new ValidationError("The pre-fill service is not available right now. Fill in the form yourself.");
    }
    throw e;
  }
  if (response.stop_reason === "refusal") throw new ValidationError("The material could not be processed. Fill in the form yourself.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new ValidationError("The pre-fill did not finish. Try a shorter extract, or fill in the form yourself.");
  }
  return { parsed: response.parsed_output as z.infer<T>, model: response.model, requestId: response._request_id ?? null };
}

/** One AI system's inventory fields, from material about it. */
export async function draftFromMaterial(material: PrefillMaterial, options: FormOptions): Promise<DraftResult & { model: string; requestId: string | null }> {
  const task = material.pdf
    ? "Propose the inventory fields for the AI system described in the document above and in the material below."
    : "Propose the inventory fields for the AI system described in the material above.";
  const { parsed, model, requestId } = await callClaude(systemPrompt(options), draftSchema(options), materialContent(material, task));
  return { ...sanitiseDraft(parsed, options), model, requestId };
}

/** Every AI system a company's website and materials point to, each with its proposed fields. */
export async function discoverFromSite(
  material: PrefillMaterial & { pages: { url: string; title: string | null; text: string }[] },
  options: FormOptions,
): Promise<DiscoveryResult & { model: string; requestId: string | null }> {
  const task = "List the AI systems the company builds, offers or uses that the material above points to, with the inventory fields for each.";
  const { parsed, model, requestId } = await callClaude(discoveryPrompt(options), discoverySchema(options), materialContent(material, task));
  return { ...sanitiseDiscovery(parsed, options), model, requestId };
}

/** Proposed answers to a company questionnaire ("About the company"), from the company's website and materials. */
export async function answersFromMaterial(material: PrefillMaterial & { pages?: { url: string; title: string | null; text: string }[] }, questionnaire: Questionnaire): Promise<CompanyDraft & { model: string; requestId: string | null }> {
  const task = "Propose answers to the company questions from the material above.";
  const { parsed, model, requestId } = await callClaude(companyPrompt(questionnaire), companySchema(questionnaire), materialContent(material, task));
  return { ...sanitiseCompany(parsed, questionnaire), model, requestId };
}
