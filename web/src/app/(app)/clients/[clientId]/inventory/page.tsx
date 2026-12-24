import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canReview, requireClient } from "@/lib/authz";
import { aiActApplies } from "@/lib/services/inventory";
import { readiness } from "@/lib/services/assessment";
import { effectiveOf, nextStep } from "@/lib/views/system-status";
import { PageHeader } from "@/components/ui/page-header";
import { prefillConfigured } from "@/lib/prefill/claude";
import { missingFields, missingSentence } from "@/lib/inventory-completeness";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { StatTile } from "@/components/ui/stat-tile";
import { ProgressBar } from "@/components/ui/progress-bar";
import { getContentVersion } from "@/lib/content/current";
import { completeness, percent } from "@/lib/services/evidence";
import { CLASSIFICATION_STATUS_LABEL, ORIGIN_LABEL, RISK_LABEL, RISK_TONE, obligationCount, roleList } from "@/lib/labels";

export default async function InventoryPage({ params }: PageProps<"/clients/[clientId]/inventory">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const { client, systems, company, expected } = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    const systems = await tx.aiSystem.findMany({
      where: { clientId: client.id },
      orderBy: { name: "asc" },
      include: {
        classifications: { where: { isCurrent: true }, select: { status: true, effective: true } },
        systemObligations: {
          select: {
            status: true,
            active: true,
            needsReassessment: true,
            obligationKey: true,
            contentVersion: true,
            evidence: { select: { requirement: true, quality: true } },
          },
        },
      },
    });
    const versions = [...new Set(systems.flatMap((s) => s.systemObligations.map((o) => o.contentVersion)))];
    const expected = new Map<string, string[]>();
    for (const v of versions) {
      for (const o of (await getContentVersion(tx, v)).obligations) expected.set(`${v}|${o.key}`, o.evidenceExpected);
    }
    // Company-level obligations (e.g. AI literacy) count once for the client.
    const company = await tx.systemObligation.findMany({
      where: { clientId: client.id, systemId: null },
      select: { status: true, active: true, needsReassessment: true },
    });
    return { client, systems, company, expected };
  });
  if (!aiActApplies(client)) redirect(`/clients/${client.id}/applicability`);

  const base = `/clients/${client.id}`;
  const reviewer = canReview(ctx);
  const effective = systems.map(effectiveOf);
  const highRisk = effective.filter((e) => e?.riskClass === "HIGH_RISK").length;
  const awaitingReview = systems.filter((s) => s.classifications[0]?.status === "PRELIMINARY").length;
  const allObligations = [...company, ...systems.flatMap((s) => s.systemObligations)];
  const open = allObligations.filter((o) => o.active && o.status !== "COMPLIANT").length;
  // Systems with at least one open obligation (company-wide ones belong to no system).
  const openSystems = systems.filter((s) => s.systemObligations.some((o) => o.active && o.status !== "COMPLIANT")).length;
  const overall = readiness(allObligations);

  return (
    <>
      <PageHeader
        crumb="Step 1 · AI inventory"
        title="AI inventory"
        subtitle="Every AI system the company builds, buys or embeds. Open a system to classify it and work through its obligations."
        actions={
          <>
            <Button href={`${base}/documents`}>Documents (PDF)</Button>
            {prefillConfigured() && <Button href={`${base}/systems/discover`}>Find on the website</Button>}
            <Button href={`${base}/systems/import`}>Import from a spreadsheet</Button>
            <Button variant="primary" href={`${base}/systems/new`}>+ Add AI system</Button>
          </>
        }
      />
      <div className="flex flex-wrap items-end justify-end gap-10 border-b border-hairline bg-ground px-8 py-4">
        <StatTile label="AI systems" value={systems.length} />
        <StatTile label="High-risk" value={highRisk} />
        <StatTile label="Awaiting review" value={awaitingReview} />
        <StatTile label="Open obligations" value={obligationCount(open, openSystems)} />
        <div className="w-40">
          <p className="text-right font-narrow text-[10px] font-semibold uppercase tracking-micro-wide text-label">Readiness</p>
          <div className="mt-1.5">
            <ProgressBar percent={overall} showLabel />
          </div>
        </div>
      </div>

      <div className="p-8">

        {systems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-neutral bg-panel p-10 text-center">
            <p className="text-[15px] font-semibold text-ink">No AI systems yet</p>
            <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">
              Add each AI system the company builds, buys or embeds, including third-party tools staff use at work.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button variant="primary" href={`${base}/systems/new`}>Add the first system</Button>
              <Button href={`${base}/systems/import`}>Import a list from a spreadsheet</Button>
              {prefillConfigured() && <Button href={`${base}/systems/discover`}>Find them on the website</Button>}
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-hairline bg-surface shadow-sm">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-ink text-panel">
                <tr className="font-narrow text-[10.5px] uppercase tracking-micro">
                  <th className="px-5 py-3 font-semibold">AI system</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Origin</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Risk class</th>
                  <th className="px-4 py-3 font-semibold">Open obligations</th>
                  <th className="px-4 py-3 font-semibold" title="Share of the expected evidence on file, not rated insufficient">
                    Evidence
                  </th>
                  <th className="px-4 py-3 font-semibold">Next action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-light">
                {systems.map((s, i) => {
                  const e = effective[i];
                  const current = s.classifications[0];
                  const missing = missingFields(s);
                  const step = nextStep(s, base, reviewer, missing.length > 0);
                  const active = s.systemObligations.filter((o) => o.active);
                  const openCount = active.filter((o) => o.status !== "COMPLIANT").length;
                  return (
                    <tr key={s.id} className="align-top hover:bg-row-hover">
                      <td className="max-w-[300px] px-5 py-3.5">
                        <Link href={`${base}/systems/${s.id}`} className="font-semibold text-ink underline-offset-2 hover:text-gold-hover hover:underline">
                          {s.name}
                        </Link>
                        {s.purpose && <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">{s.purpose}</p>}
                        {missing.length > 0 && (
                          <p className="mt-1 text-[11.5px] text-gold-deep" title={`Missing: ${missingSentence(missing)}`}>
                            <Tag tone="prelim">Incomplete</Tag> <span className="ml-1">{missing.length} field{missing.length > 1 ? "s" : ""} missing</span>
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[12.5px]">{s.ownerName || <span className="text-disabled">—</span>}</td>
                      <td className="px-4 py-3.5 text-[12.5px]">
                        {s.origin ? ORIGIN_LABEL[s.origin] : <span className="text-disabled">—</span>}
                        {s.supplier && <span className="block text-[11.5px] text-muted">{s.supplier}</span>}
                      </td>
                      <td className="px-4 py-3.5 text-[12.5px]">{e ? roleList(e.roles as string[]) : <span className="text-disabled">—</span>}</td>
                      <td className="px-4 py-3.5">
                        {e ? (
                          <div className="space-y-1">
                            <Tag tone={RISK_TONE[e.riskClass as string]}>{RISK_LABEL[e.riskClass as string]}</Tag>
                            <p className={`text-[11px] ${s.classificationStale ? "font-semibold text-gold-deep" : "text-muted"}`}>
                              {s.classificationStale ? "Outdated" : CLASSIFICATION_STATUS_LABEL[current!.status]}
                            </p>
                          </div>
                        ) : (
                          <Tag tone="muted">Not classified</Tag>
                        )}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        {e ? (
                          <>
                            {openCount}
                            <span className="text-muted"> / {active.length}</span>
                          </>
                        ) : (
                          <span className="text-disabled">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {(() => {
                          const pct = percent(active.map((o) => completeness(expected.get(`${o.contentVersion}|${o.obligationKey}`) ?? [], o.evidence)));
                          return pct === null ? (
                            <span className="text-disabled">—</span>
                          ) : (
                            <Link href={`${base}/gap-assessment`} className="block w-24" title="Open evidence & gap assessment">
                              <ProgressBar percent={pct} showLabel />
                            </Link>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3.5">
                        {step ? (
                          <Link
                            href={step.href}
                            className={`whitespace-nowrap text-[12.5px] font-semibold underline-offset-2 hover:underline ${step.urgent ? "text-gold-hover" : "text-muted"}`}
                          >
                            {step.label} →
                          </Link>
                        ) : (
                          <span className="text-[12px] text-muted">Up to date</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
