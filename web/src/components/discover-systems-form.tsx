"use client";

import { useActionState } from "react";
import type { DiscoverState } from "@/lib/actions/prefill";
import { PrefillPanel } from "@/components/prefill-panel";

const card = "max-w-4xl rounded-xl border border-hairline bg-surface p-6 shadow-sm";
const kicker = "font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide";

/**
 * "Find AI systems on the website" (data entry, Dec 2026): Claude proposes a
 * list; the person ticks what to keep; each is added as a record to complete.
 */
export function DiscoverSystemsForm({
  discoverAction,
  addAction,
  labels,
}: {
  discoverAction: (prev: DiscoverState, form: FormData) => Promise<DiscoverState>;
  addAction: (form: FormData) => void | Promise<void>;
  labels: { origin: Record<string, string>; areas: Record<string, string> };
}) {
  const [state, run, pending] = useActionState(discoverAction, {});
  const systems = state.systems ?? [];
  const short = (s: string) => s.split(/[.(]/)[0].trim();

  return (
    <div className="space-y-6">
      <PrefillPanel
        action={run}
        pending={pending}
        error={state.error}
        values={state.values}
        open={!systems.length}
        title="Read the company's website"
        description="We read the home page and up to five pages about its products and services. You can add a presentation or notes too."
        urlHint="The company's home page, e.g. https://www.example.com"
        button="Find AI systems"
        pendingNote="Reading several pages can take a minute or two."
        kicker="Step 1 · Material"
      />

      {systems.length > 0 && (
        <form key={state.runId} action={addAction} className={card}>
          <p className={`${kicker} text-gold-hover`}>Proposed</p>
          <h2 className="text-[15px] font-semibold text-ink">
            {systems.length} possible AI system{systems.length === 1 ? "" : "s"}
          </h2>
          <p role="status" className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-muted">
            From {state.sources?.length ?? 0} source{state.sources?.length === 1 ? "" : "s"}. Untick what is not an AI system or not the
            company&rsquo;s. The ones you keep are added as incomplete records: open each one to check it, add the owner and what is missing,
            then classify it.
          </p>
          <input type="hidden" name="payload" value={JSON.stringify(systems.map((s) => s.draft))} />
          <input type="hidden" name="source" value={state.values?.url || "the material you gave"} />
          <ul className="mt-4 divide-y divide-hairline-light rounded-lg border border-hairline">
            {systems.map((s, i) => (
              <li key={i} className="flex gap-3 px-4 py-3">
                <input
                  type="checkbox"
                  name="include"
                  value={i}
                  defaultChecked
                  aria-label={`Add ${s.draft.name}`}
                  className="mt-1 accent-[var(--color-gold)]"
                />
                <div className="min-w-0 text-[12.5px]">
                  <p className="text-[13.5px] font-semibold text-ink">{s.draft.name}</p>
                  {s.draft.purpose && <p className="text-body">{s.draft.purpose}</p>}
                  <p className="mt-1 text-muted">
                    {[
                      s.draft.origin && short(labels.origin[s.draft.origin] ?? s.draft.origin),
                      s.draft.supplier,
                      s.draft.areas?.map((a) => short(labels.areas[a] ?? a)).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {s.evidence && (
                    <p className="mt-1 text-[12px] italic text-muted">
                      &ldquo;{s.evidence}&rdquo;
                      {s.sourceUrl && (
                        <>
                          {" "}
                          <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="not-italic underline">
                            source
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {state.notes && state.notes.length > 0 && (
            <div className="mt-4 rounded-lg border border-gold/30 bg-gold-tint px-4 py-3 text-[12.5px] text-body">
              <p className="font-semibold text-ink">Also check</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {state.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="rounded-[10px] border border-transparent bg-ink px-4 py-2 text-[12.5px] font-semibold text-rail-text shadow-sm hover:bg-ink-hover">
              Add the ticked systems
            </button>
            <span className="text-[12px] text-muted">AI proposes; nothing is classified until you complete each record.</span>
          </div>
        </form>
      )}
    </div>
  );
}
