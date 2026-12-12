import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { ValidationError } from "@/lib/services/classification";
import { draftSchema, sanitiseDraft, systemPrompt, type DraftResult, type FormOptions } from "./draft";

/**
 * The Claude call behind the inventory pre-fill. The prompt holds only the
 * one client's material and the form's option lists; nothing from other
 * clients or tenants. Claude returns structured output that is checked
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

export async function draftFromMaterial(material: PrefillMaterial, options: FormOptions): Promise<DraftResult & { model: string; requestId: string | null }> {
  if (!prefillConfigured()) throw new ValidationError("Pre-filling is not switched on for this platform yet.");
  client ??= new Anthropic({ timeout: 120_000 });

  const content: BetaContentBlockParam[] = [];
  if (material.pdf) {
    content.push({ type: "document", title: material.pdf.name, source: { type: "base64", media_type: "application/pdf", data: material.pdf.base64 } });
  }
  const parts: string[] = [];
  if (material.page) {
    parts.push(`<web_page url="${material.page.url}"${material.page.title ? ` title="${material.page.title.replace(/"/g, "'")}"` : ""}>\n${material.page.text}\n</web_page>`);
  }
  if (material.notes) parts.push(`<notes_from_the_company>\n${material.notes}\n</notes_from_the_company>`);
  parts.push(
    material.pdf
      ? "Propose the inventory fields for the AI system described in the document above and in the material below."
      : "Propose the inventory fields for the AI system described in the material above.",
  );
  content.push({ type: "text", text: parts.join("\n\n") });

  let response;
  try {
    response = await client.beta.messages.parse({
      model: PREFILL_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: systemPrompt(options),
      output_config: { effort: "medium", format: betaZodOutputFormat(draftSchema(options)) },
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
  return { ...sanitiseDraft(response.parsed_output, options), model: response.model, requestId: response._request_id ?? null };
}
