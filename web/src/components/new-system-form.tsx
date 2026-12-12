"use client";

import { useActionState } from "react";
import type { PrefillState } from "@/lib/actions/prefill";
import { SystemForm, type FactQuestions } from "@/components/system-form";

const input = "w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px] text-ink";

/**
 * "Add an AI system" with the optional pre-fill above it (feedback 2.10): the
 * client may give its website, paste text or upload a PDF, and Claude proposes
 * values for the form. The form is not replaced: the person checks it and saves.
 */
export function NewSystemForm({
  action,
  prefillAction,
  prefillEnabled,
  cancelHref,
  facts,
  suggestedAreas,
}: {
  action: (form: FormData) => void | Promise<void>;
  prefillAction: (prev: PrefillState, form: FormData) => Promise<PrefillState>;
  prefillEnabled: boolean;
  cancelHref: string;
  facts: FactQuestions;
  suggestedAreas: string[];
}) {
  const [state, run, pending] = useActionState(prefillAction, {});
  const filled = state.draft ? Object.keys(state.draft).length : 0;

  return (
    <div className="space-y-6">
      {prefillEnabled && (
        <details open={!state.draft} className="group max-w-3xl rounded-xl border border-hairline bg-surface p-6 shadow-sm">
          <summary className="cursor-pointer list-none">
            <span className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-gold-hover">Optional</span>
            <span className="block text-[15px] font-semibold text-ink">
              Pre-fill the form from your website or materials{" "}
              <span className="text-[12.5px] font-normal text-muted group-open:hidden">Show →</span>
            </span>
            <span className="block text-[12.5px] text-muted">
              Give a product page, paste a description or upload a PDF. We propose answers; you check and correct them before saving.
            </span>
          </summary>
          <form action={run} className="mt-4 space-y-4">
            <label className="block">
              <span className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">Web address</span>
              <span className="block text-[12px] text-muted">The page that best describes this one system, e.g. its product page.</span>
              <input name="url" type="url" defaultValue={state.values?.url} placeholder="https://" className={`mt-1.5 ${input}`} />
            </label>
            <label className="block">
              <span className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">Or paste text</span>
              <span className="block text-[12px] text-muted">A product description, an internal note, a pitch deck&rsquo;s text.</span>
              <textarea name="notes" rows={3} defaultValue={state.values?.notes} maxLength={30000} className={`mt-1.5 ${input}`} />
            </label>
            <label className="block">
              <span className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">Or upload a PDF</span>
              <span className="block text-[12px] text-muted">Up to 4 MB, e.g. a product sheet or technical overview.</span>
              <input name="file" type="file" accept="application/pdf,.pdf" className="mt-1.5 block text-[12.5px] text-body" />
            </label>
            {state.error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
                {state.error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={pending}
                className="rounded-lg border border-transparent bg-ink px-4 py-2 text-[12.5px] text-panel shadow-sm hover:bg-ink-hover disabled:opacity-60"
              >
                {pending ? "Reading the material…" : "Pre-fill the form"}
              </button>
              {pending && <span className="text-[12px] text-muted">This can take up to a minute.</span>}
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">
              The material is sent to Claude (Anthropic) only to propose these answers, under terms that do not allow training on it. AI
              never decides the classification: that is worked out from your answers by fixed rules in the next step.
            </p>
          </form>
        </details>
      )}

      {state.draft && (
        <div role="status" className="max-w-3xl rounded-xl border border-gold/40 bg-gold-tint px-5 py-4 text-[13px] leading-relaxed text-body">
          <p className="font-semibold text-ink">
            {filled} field{filled === 1 ? "" : "s"} pre-filled from {state.sources?.join(", ")}.
          </p>
          <p className="mt-1">
            Check every field and correct what is wrong: nothing is saved until you click &ldquo;Add and classify&rdquo;. The accountable owner
            is always yours to fill in.
          </p>
          {state.gaps && state.gaps.length > 0 && (
            <>
              <p className="mt-2 font-semibold text-ink">Still to check or add</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {state.gaps.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <SystemForm
        key={state.runId ?? "blank"}
        action={action}
        submitLabel="Add and classify →"
        cancelHref={cancelHref}
        facts={facts}
        suggestedAreas={suggestedAreas}
        prefill={state.draft}
      />
    </div>
  );
}
