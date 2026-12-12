import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { requireClient } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { normaliseAnswers } from "@/lib/content/engine";
import { applicabilityResult } from "@/lib/services/inventory";
import { submitOtherLaws } from "@/lib/actions/clients";
import { QuestionnaireForm } from "@/components/questionnaire-form";
import { FindingsList } from "@/components/findings-list";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Citation } from "@/components/ui/citation";
import { formatDate } from "@/lib/labels";
import type { Answers } from "@/lib/content/types";

/**
 * The optional check of other EU laws (content draft 9): GDPR, NIS2, DORA,
 * the Cyber Resilience Act and the Data Act. Separate from the AI Act
 * applicability check, so the company knows why it answers these questions.
 */
export default async function OtherLawsPage({ params }: PageProps<"/clients/[clientId]/other-laws">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const { client, content } = await withTenant(ctx, async (tx) => ({
    client: await requireClient(tx, ctx, clientId),
    content: await getCurrentContent(tx),
  }));
  const result = applicabilityResult(client);
  if (!result || !content.otherLaws) redirect(`/clients/${clientId}/applicability`);
  const ran = !!result.otherLawsAt;

  return (
    <>
      <PageHeader
        crumb="About the company · Optional"
        title="Find out which other EU laws apply to you"
        subtitle="Using AI often comes with other duties: personal data, cybersecurity, data sharing. Five short questions show which other EU laws may apply to the company. This is optional and does not change the AI Act assessment. Actum covers the AI Act; for the other laws, a SenecAI consultant can help."
        actions={<Button href={`/clients/${clientId}/applicability`}>← About the company</Button>}
      />
      <div className="grid gap-6 p-8 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <QuestionnaireForm
          questionnaire={content.otherLaws}
          initial={normaliseAnswers(content.otherLaws, (client.profile as Answers | null) ?? {})}
          action={submitOtherLaws.bind(null, client.id)}
          submitLabel={ran ? "Check again" : "Check"}
        />

        <div className="space-y-4 xl:sticky xl:top-6">
          {!ran ? (
            <Panel>
              <p className="text-[13.5px] text-muted">The result appears here once the questions are answered.</p>
            </Panel>
          ) : (
            <Panel padded={false}>
              <div className="border-b border-hairline px-5 py-3">
                <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-gold-hover">Result</p>
                <p className="text-[12px] text-muted">
                  {formatDate(result.otherLawsAt)} · content {result.otherLawsContentVersion}
                </p>
              </div>
              {(result.otherFindings ?? []).length ? (
                <FindingsList findings={result.otherFindings ?? []} client={client} />
              ) : (
                <p className="px-5 py-4 text-[13px] text-muted">None of these laws appears to apply, on these answers.</p>
              )}
            </Panel>
          )}
          {ran && (result.otherReasoning ?? []).length > 0 && (
            <Panel>
              <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">Why</p>
              <ul className="mt-2 space-y-2.5">
                {(result.otherReasoning ?? []).map((r) => (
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
