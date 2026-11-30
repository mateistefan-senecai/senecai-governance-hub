import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { requireClient } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { aiActApplies, type Finding } from "@/lib/services/inventory";
import { submitApplicability } from "@/lib/actions/clients";
import { requestConsultation } from "@/lib/actions/demo-requests";
import { QuestionnaireForm } from "@/components/questionnaire-form";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import { Button } from "@/components/ui/button";
import { Citation } from "@/components/ui/citation";
import { formatDate } from "@/lib/labels";
import type { Answers, Firing } from "@/lib/content/types";

const APPLIES_LABEL = { yes: "Applies", likely: "Likely applies", no: "Does not apply" } as const;

export default async function ApplicabilityPage({ params }: PageProps<"/clients/[clientId]/applicability">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const { client, content } = await withTenant(ctx, async (tx) => ({
    client: await requireClient(tx, ctx, clientId),
    content: await getCurrentContent(tx),
  }));
  const result = client.applicability as { findings: Finding[]; reasoning: Firing[] } | null;

  return (
    <>
      <PageHeader
        crumb="Before the six steps"
        title="Applicability check"
        subtitle="A few questions about the company decide which regulations apply, each with the provision it rests on. A positive AI Act result opens the AI inventory."
        actions={
          aiActApplies(client) && (
            <Button variant="gold" size="lg" href={`/clients/${client.id}/inventory`}>
              Open the AI inventory →
            </Button>
          )
        }
      />
      <div className="grid gap-6 p-8 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <QuestionnaireForm
          questionnaire={content.applicability}
          initial={(client.profile as Answers | null) ?? {}}
          action={submitApplicability.bind(null, client.id)}
          submitLabel={result ? "Re-run the check" : "Run the check"}
        />

        <div className="space-y-4 xl:sticky xl:top-6">
          {aiActApplies(client) && (
            <div className="rounded-2xl border border-gold/30 bg-gold-tint p-5 shadow-[0_20px_40px_-24px_rgb(138_90_51/45%)]">
              <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-gold-deep">Next step · 1 of 6</p>
              <h2 className="mt-1 font-display text-[19px] font-semibold leading-snug text-ink">The AI Act applies to {client.name}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-body">
                List the AI systems the company builds, buys or uses. Each one is then classified and gets its obligations.
              </p>
              <Button variant="gold" size="lg" href={`/clients/${client.id}/inventory`} className="mt-4 w-full">
                Open the AI inventory →
              </Button>
            </div>
          )}
          {!result ? (
            <Panel>
              <p className="text-[13.5px] text-muted">The result appears here once the check has been run.</p>
            </Panel>
          ) : (
            <Panel padded={false}>
              <div className="border-b border-hairline px-5 py-3">
                <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-gold-hover">Result</p>
                <p className="text-[12px] text-muted">
                  {formatDate(client.applicabilityAt)} · content {client.applicabilityContentVersion}
                </p>
              </div>
              <ul className="divide-y divide-hairline-light">
                {result.findings.map((f) => (
                  <li key={f.regulation} className={`px-5 py-3.5 ${f.coveredInThisVersion || f.servicesAvailable ? "" : "opacity-75"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[13.5px] font-semibold text-ink">{f.name}</p>
                      <Tag tone={f.applies === "yes" ? (f.coveredInThisVersion ? "gold-fill" : "outline") : "muted"}>
                        {APPLIES_LABEL[f.applies]}
                      </Tag>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{f.summary}</p>
                    <Citation>{f.provision}</Citation>
                    {f.servicesAvailable && f.applies !== "no" && (
                      <details className="group mt-2">
                        <summary className="inline-flex cursor-pointer list-none items-center rounded-lg bg-ink px-3 py-2 text-left text-[12px] font-semibold leading-snug text-rail-text hover:bg-ink-hover">
                          Consult a SenecAI consultant to find out about applicability and obligations →
                        </summary>
                        <form action={requestConsultation.bind(null, client.id, f.regulation)} className="mt-2 space-y-2">
                          <label htmlFor={`msg-${f.regulation}`} className="sr-only">
                            Message
                          </label>
                          <textarea
                            id={`msg-${f.regulation}`}
                            name="message"
                            rows={3}
                            maxLength={2000}
                            placeholder="What would you like to know? (optional)"
                            className="block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[12.5px] text-ink"
                          />
                          <p className="text-[11.5px] text-muted">
                            A SenecAI consultant receives your name, email, {client.name} and your message, and will contact you.
                          </p>
                          <Button size="sm" variant="primary">
                            Send request
                          </Button>
                        </form>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {result && result.reasoning.length > 0 && (
            <Panel>
              <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">Why</p>
              <ul className="mt-2 space-y-2.5">
                {result.reasoning.map((r) => (
                  <li key={r.ruleId} className="text-[12.5px] leading-relaxed text-body">
                    {r.rationale} <Citation>{r.citation}</Citation>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
