"use client";

import { useActionState } from "react";
import type { CompanyPrefillState } from "@/lib/actions/prefill";
import type { Answers, Questionnaire } from "@/lib/content/types";
import { QuestionnaireForm } from "@/components/questionnaire-form";
import { PrefillPanel } from "@/components/prefill-panel";

/**
 * "About the company" with the optional pre-fill above it (data entry, Dec
 * 2026). Proposed answers fill only questions not answered yet; the person
 * checks them and runs the check, whose result comes from the rules.
 */
export function CompanyForm({
  questionnaire,
  initial,
  action,
  submitLabel,
  prefillAction,
  prefillEnabled,
}: {
  questionnaire: Questionnaire;
  initial: Answers;
  action: (form: FormData) => void | Promise<void>;
  submitLabel: string;
  prefillAction: (prev: CompanyPrefillState, form: FormData) => Promise<CompanyPrefillState>;
  prefillEnabled: boolean;
}) {
  const [state, run, pending] = useActionState(prefillAction, {});
  const proposed = state.answers ?? {};
  const applied = Object.keys(proposed).filter((k) => !(k in initial));
  const textOf = (id: string) => questionnaire.sections.flatMap((s) => s.questions).find((q) => q.id === id)?.text ?? id;

  return (
    <div className="min-w-0 space-y-6">
      {prefillEnabled && (
        <PrefillPanel
          action={run}
          pending={pending}
          error={state.error}
          values={state.values}
          open={!state.answers && !Object.keys(initial).length}
          title="Pre-fill these questions from the company's website"
          description="Give the website, paste a description or upload a presentation. We propose answers; you check them before running the check."
          urlHint="The company's home page or its About page."
          button="Propose answers"
        />
      )}
      {state.answers && (
        <div role="status" className="max-w-3xl rounded-xl border border-gold/40 bg-gold-tint px-5 py-4 text-[13px] leading-relaxed text-body">
          <p className="font-semibold text-ink">
            {applied.length
              ? `${applied.length} answer${applied.length === 1 ? "" : "s"} proposed from ${state.sources?.join(", ")}.`
              : "Every question the material answers was already answered; nothing was changed."}
          </p>
          {applied.length > 0 && (
            <p className="mt-1">
              Proposed: {applied.map(textOf).join("; ")}. Answers you had already given were kept. Check every answer before you run the check.
            </p>
          )}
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
      <QuestionnaireForm
        key={state.runId ?? "saved"}
        questionnaire={questionnaire}
        initial={{ ...proposed, ...initial }}
        action={action}
        submitLabel={submitLabel}
      />
    </div>
  );
}
