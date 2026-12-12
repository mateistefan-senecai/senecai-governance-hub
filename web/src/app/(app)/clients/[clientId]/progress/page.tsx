import Link from "next/link";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canReview, requireClient } from "@/lib/authz";
import { loadProgress, type Step } from "@/lib/services/progress";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { ProgressBar } from "@/components/ui/progress-bar";
import { NextTaskLink } from "@/components/next-task-link";

/**
 * "Where did I leave off?": every step from the company information to the
 * roadmap and the PDF, what is done in each, and one button to the first
 * thing still open.
 */
export default async function ProgressPage({ params }: PageProps<"/clients/[clientId]/progress">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const isReviewer = canReview(ctx);
  const { progress, client } = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    return { client, progress: await loadProgress(tx, client.id, isReviewer) };
  });
  const { steps, current, completed, stopped } = progress;
  const percent = Math.round((completed / steps.length) * 100);
  const currentIndex = current ? steps.indexOf(current) : -1;

  return (
    <>
      <PageHeader
        crumb="Your progress"
        title="Where you left off"
        subtitle={
          isReviewer
            ? `The way through the assessment of ${client.name}, from the company information to the roadmap and the PDFs. The button takes you to the first thing still open.`
            : "Your way through the AI Act assessment, from the company information to the roadmap and your self-assessment PDF. The button takes you straight to the first thing still open."
        }
      />
      <div className="max-w-4xl space-y-6 p-8">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="min-w-0 flex-1">
              <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">
                {stopped ? "Finished" : current ? `Step ${currentIndex + 1} of ${steps.length} · ${current.title}` : "All steps done"}
              </p>
              <p className="mt-1 text-[17px] font-semibold text-ink">
                {stopped
                  ? stopped
                  : current?.next
                    ? current.next.label
                    : current
                      ? current.description
                      : isReviewer
                        ? "Everything is in and the gap assessment is released. Keep the record current as things change."
                        : "Everything is in and your self-assessment PDF is up to date. Your reviewer confirms the assessment."}
              </p>
              <div className="mt-3 max-w-sm">
                <ProgressBar percent={percent} height="md" showLabel />
              </div>
            </div>
            {current?.next && (
              <NextTaskLink
                href={current.next.href}
                className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-transparent bg-gold px-5 py-3 text-[14px] font-semibold text-white shadow-md transition-colors hover:bg-gold-hover hover:shadow-lg"
              >
                Continue →
              </NextTaskLink>
            )}
          </div>
        </Panel>

        <ol className="space-y-3">
          {steps.map((step, i) => (
            <StepRow key={step.id} step={step} n={i + 1} />
          ))}
        </ol>
      </div>
    </>
  );
}

const MARK: Record<Step["status"], { label: string; className: string }> = {
  done: { label: "Done", className: "border-gold bg-gold text-white" },
  current: { label: "You are here", className: "border-ink bg-ink text-rail-text" },
  todo: { label: "To do", className: "border-hairline bg-surface text-muted" },
  locked: { label: "Not needed yet", className: "border-hairline bg-panel text-label" },
};

function StepRow({ step, n }: { step: Step; n: number }) {
  const mark = MARK[step.status];
  const muted = step.status === "locked";
  return (
    <li
      id={step.id}
      className={`flex gap-4 rounded-xl border p-4 ${step.status === "current" ? "border-gold bg-gold-tint/40 shadow-sm" : "border-hairline bg-surface"} ${muted ? "opacity-60" : ""}`}
    >
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full border text-[13px] font-semibold ${mark.className}`} aria-hidden="true">
        {step.status === "done" ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-[15px] font-semibold text-ink">
            {muted ? (
              step.title
            ) : (
              <Link href={step.href} className="hover:underline">
                {step.title}
              </Link>
            )}
            <span className="sr-only"> · {mark.label}</span>
          </h2>
          <span className="text-[12px] text-muted">
            {step.total > 0 && step.id !== "company" && step.id !== "report" && step.id !== "systems" ? `${step.done} of ${step.total}` : null}
            {step.status !== "locked" && <span className="ml-2 font-semibold text-ink">{mark.label}</span>}
          </span>
        </div>
        <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{step.description}</p>
        {step.detail && <p className="mt-1 text-[12.5px] text-body">{step.detail}</p>}
        {step.next && step.status !== "locked" && (
          <NextTaskLink href={step.next.href} className="mt-2 inline-block text-[12.5px] font-semibold text-gold-hover hover:underline">
            {step.next.label} →
          </NextTaskLink>
        )}
      </div>
    </li>
  );
}
