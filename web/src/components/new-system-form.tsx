"use client";

import { useActionState } from "react";
import type { PrefillState } from "@/lib/actions/prefill";
import { SystemForm, type FactQuestions, type FormValues } from "@/components/system-form";
import { PrefillPanel } from "@/components/prefill-panel";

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
  copy,
}: {
  action: (form: FormData) => void | Promise<void>;
  prefillAction: (prev: PrefillState, form: FormData) => Promise<PrefillState>;
  prefillEnabled: boolean;
  cancelHref: string;
  facts: FactQuestions;
  suggestedAreas: string[];
  /** "Duplicate": the values of the system copied from, and its name. */
  copy?: { fromId: string; fromName: string; values: FormValues };
}) {
  const [state, run, pending] = useActionState(prefillAction, {});
  const filled = state.draft ? Object.keys(state.draft).length : 0;

  return (
    <div className="space-y-6">
      {copy && !state.draft && (
        <div role="status" className="max-w-3xl rounded-xl border border-gold/40 bg-gold-tint px-5 py-4 text-[13px] leading-relaxed text-body">
          <p className="font-semibold text-ink">Copied from {copy.fromName}.</p>
          <p className="mt-1">
            Every field is filled in from that system. Give this one its own name and change what differs. Nothing is saved until you click
            &ldquo;Add and classify&rdquo;, and the new system is classified on its own.
          </p>
        </div>
      )}

      {prefillEnabled && !copy && (
        <PrefillPanel
          action={run}
          pending={pending}
          error={state.error}
          values={state.values}
          open={!state.draft}
          title="Pre-fill the form from your website or materials"
          description="Give a product page, paste a description or upload a PDF. We propose answers; you check and correct them before saving."
          urlHint="The page that best describes this one system, e.g. its product page."
          button="Pre-fill the form"
        />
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
        prefill={state.draft ?? copy?.values}
        copiedFrom={state.draft ? undefined : copy?.fromId}
        allowIncomplete
      />
    </div>
  );
}
