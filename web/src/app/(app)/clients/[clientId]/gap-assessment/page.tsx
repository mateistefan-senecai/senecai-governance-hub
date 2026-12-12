import Link from "next/link";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canReview, requireClient } from "@/lib/authz";
import { SelfAssessmentLink } from "@/components/self-assessment-link";
import { getContentVersion } from "@/lib/content/current";
import { readiness } from "@/lib/services/assessment";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat-tile";
import { ProgressBar } from "@/components/ui/progress-bar";
import { OBLIGATION_STATUS_LABEL, OBLIGATION_STATUS_TONE, ROLE_LABEL, formatDate, obligationCount } from "@/lib/labels";
import { completeness, percent } from "@/lib/services/evidence";
import type { ContentBundle } from "@/lib/content/types";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "missing", label: "Evidence missing" },
  { id: "rating", label: "Evidence to rate" },
  { id: "NOT_ASSESSED", label: "Not assessed" },
  { id: "GAP", label: "Gap" },
  { id: "PARTIAL", label: "Partial" },
  { id: "COMPLIANT", label: "Compliant" },
  { id: "reassess", label: "To re-assess" },
  { id: "self", label: "Self-assessed" },
] as const;

/**
 * Steps 4 and 5 for the whole client, as one step since Dec 2026 (product
 * owner, after the pilot demos): every obligation that applies to its AI
 * systems, the evidence on file against what the law expects, and the status.
 * Evidence is added, and each obligation assessed, on its own page.
 */
export default async function GapAssessmentPage({ params, searchParams }: PageProps<"/clients/[clientId]/gap-assessment">) {
  const { clientId } = await params;
  const filter = String((await searchParams).status ?? "all");
  const ctx = await getCtx();
  const { systems, company, bundles } = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    // Company-level obligations (e.g. AI literacy) are recorded once per client.
    const include = { evidence: { select: { requirement: true, quality: true } } } as const;
    const company = await tx.systemObligation.findMany({
      where: { clientId: client.id, systemId: null, active: true },
      orderBy: { obligationKey: "asc" },
      include,
    });
    const systems = await tx.aiSystem.findMany({
      where: { clientId: client.id },
      orderBy: { name: "asc" },
      include: {
        systemObligations: { where: { active: true }, orderBy: [{ appliesFrom: "asc" }, { obligationKey: "asc" }], include },
        classifications: { where: { isCurrent: true }, select: { status: true } },
      },
    });
    const versions = [...new Set([...company, ...systems.flatMap((s) => s.systemObligations)].map((o) => o.contentVersion))];
    const bundles = new Map<string, ContentBundle>();
    for (const v of versions) bundles.set(v, await getContentVersion(tx, v));
    return { systems, company, bundles };
  });

  const all = [...company, ...systems.flatMap((s) => s.systemObligations)];
  const count = (status: string) => all.filter((o) => o.status === status).length;
  const isSelf = (o: (typeof all)[number]) => o.selfAssessed && o.status !== "NOT_ASSESSED";
  const selfCount = all.filter(isSelf).length;
  const isReviewer = canReview(ctx);
  const def = (o: (typeof all)[number]) => bundles.get(o.contentVersion)?.obligations.find((d) => d.key === o.obligationKey);
  const partsOf = (o: (typeof all)[number]) => completeness(def(o)?.evidenceExpected ?? [], o.evidence);
  const awaiting = (o: (typeof all)[number]) => o.evidence.filter((e) => !e.quality).length;
  const toRate = all.reduce((n, o) => n + awaiting(o), 0);
  const matches = (o: (typeof all)[number]) => {
    if (filter === "all") return true;
    if (filter === "missing") return partsOf(o).provided < partsOf(o).expected;
    if (filter === "rating") return awaiting(o) > 0;
    if (filter === "reassess") return o.needsReassessment;
    if (filter === "self") return isSelf(o);
    return o.status === filter;
  };
  const withObligations = systems.filter((s) => s.systemObligations.length > 0).length;
  const base = `/clients/${clientId}`;

  return (
    <>
      <PageHeader
        crumb="Step 4 · Evidence & gap assessment"
        title="Evidence & gap assessment"
        subtitle={
          isReviewer
            ? "Every obligation that applies to the client's AI systems: the evidence on file against what the law expects, and the status. Open an obligation to add or rate evidence and to confirm its status: compliant, partial or gap, with your rationale. Self-assessments by the company wait for your confirmation. Gaps and partials become actions on the roadmap."
            : "Every obligation that applies to your AI systems. Open one to add what you already have (a file, a link or a note) and to assess it yourself: compliant, partial or gap, and why. Gaps and partials become actions on your roadmap. Download your self-assessment PDF at any time; your reviewer confirms each assessment for the reviewed version."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <SelfAssessmentLink clientId={clientId} variant={isReviewer ? "ghost" : "gold"} label="Self-assessment PDF" />
            <Button href={`${base}/documents#GAP_ASSESSMENT`}>{isReviewer ? "Gap assessment PDF" : "Reviewed PDFs"}</Button>
          </div>
        }
      />
      <div className="flex flex-wrap items-end justify-end gap-10 border-b border-hairline bg-ground px-8 py-4">
        <StatTile label="Obligations" value={obligationCount(all.length, withObligations)} />
        <StatTile label="Evidence complete" value={(() => { const v = percent(all.map(partsOf)); return v === null ? "—" : `${v}%`; })()} />
        {toRate > 0 && <StatTile label="Evidence to rate" value={toRate} />}
        <StatTile label="Not assessed" value={count("NOT_ASSESSED")} />
        <StatTile label="Gap" value={count("GAP")} />
        <StatTile label="Partial" value={count("PARTIAL")} />
        <StatTile label="Compliant" value={count("COMPLIANT")} />
        {selfCount > 0 && <StatTile label="Self-assessed" value={selfCount} />}
        <div className="w-40">
          <p className="text-right font-narrow text-[10px] font-semibold uppercase tracking-micro-wide text-label">Readiness</p>
          <div className="mt-1.5">
            <ProgressBar percent={readiness(all)} showLabel />
          </div>
        </div>
      </div>

      <div className="space-y-8 p-8">
        {isReviewer && toRate > 0 && (
          <p className="rounded-xl border border-gold/30 bg-gold-tint px-4 py-3 text-[13px] text-gold-deep">
            {toRate} evidence item{toRate === 1 ? "" : "s"} waiting for your rating.{" "}
            <Link href={`${base}/gap-assessment?status=rating`} className="font-semibold underline-offset-2 hover:underline">
              Show them →
            </Link>
          </p>
        )}
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.id}
              href={f.id === "all" ? `${base}/gap-assessment` : `${base}/gap-assessment?status=${f.id}`}
              aria-current={filter === f.id ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold ${
                filter === f.id ? "border-ink bg-ink text-rail-text" : "border-hairline bg-surface text-body hover:border-gold"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </nav>

        {all.length === 0 && (
          <Panel>
            <p className="text-[13.5px] text-muted">
              No obligations yet. They appear once an AI system has been classified in the{" "}
              <Link href={`${base}/inventory`} className="font-semibold text-gold-hover hover:underline">
                AI inventory
              </Link>
              .
            </p>
          </Panel>
        )}

        {[{ id: "company", name: "Company-wide", note: "Duties of the company as a whole, not of a single AI system.", obligations: company }]
          .concat(systems.map((s) => ({ id: s.id, name: s.name, note: "", obligations: s.systemObligations })))
          .filter((g) => g.id !== "company" || g.obligations.length > 0)
          .map((g) => {
          const s = systems.find((x) => x.id === g.id);
          const items = g.obligations.filter(matches);
          if (!items.length) return null;
          const href = `${base}/systems/${g.id}`;
          return (
            <section key={g.id}>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-ink">
                    {s ? (
                      <Link href={href} className="hover:underline">
                        {g.name}
                      </Link>
                    ) : (
                      g.name
                    )}
                  </h2>
                  <p className="text-[12.5px] text-muted">
                    {g.obligations.length} obligation{g.obligations.length === 1 ? "" : "s"}
                    {g.note && ` · ${g.note}`}
                    {s?.classifications[0]?.status === "PRELIMINARY" && " · classification awaiting review"}
                    {s?.classificationStale && " · classification outdated"}
                  </p>
                </div>
                <div className="w-40">
                  <ProgressBar percent={readiness(g.obligations)} showLabel />
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-hairline bg-surface shadow-sm">
                <ul className="divide-y divide-hairline-light">
                  {items.map((o) => {
                    const d = def(o);
                    const p = partsOf(o);
                    const pending = awaiting(o);
                    return (
                      <li key={o.id}>
                        <Link
                          href={`${href}/obligations/${o.id}`}
                          className="grid gap-x-5 gap-y-1 px-5 py-3.5 hover:bg-row-hover md:grid-cols-[110px_minmax(0,1fr)_90px_130px_120px_110px]"
                        >
                          <span className="font-mono text-[12px] text-label">{d?.article ?? o.obligationKey}</span>
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-medium text-ink">{d?.title ?? o.obligationKey}</span>
                            {o.statusRationale && <span className="block truncate text-[12px] text-muted">{o.statusRationale}</span>}
                            {o.needsReassessment && <span className="block text-[12px] text-gold-deep">Changed since assessed: re-assess</span>}
                            {o.proposedStatus && o.proposedStatus !== o.status && (
                              <span className="block text-[12px] text-muted">The evidence suggests: {OBLIGATION_STATUS_LABEL[o.proposedStatus]}</span>
                            )}
                          </span>
                          <span className="text-[12.5px] tabular-nums text-body" title="Expected evidence on file">
                            {p.expected ? `${p.provided} of ${p.expected}` : "—"}
                            <span className="block text-[11px] text-muted">{pending > 0 ? `${pending} to rate` : "evidence"}</span>
                          </span>
                          <span className="text-[12.5px] text-body">
                            {o.party.split(" & ").map((p) => ROLE_LABEL[p] ?? p).join(" & ")}
                          </span>
                          <span className="text-[12.5px] text-body">{o.appliesFrom ? `From ${formatDate(o.appliesFrom)}` : "—"}</span>
                          <span className="md:text-right">
                            <Tag tone={OBLIGATION_STATUS_TONE[o.status]}>{OBLIGATION_STATUS_LABEL[o.status]}</Tag>
                            {isSelf(o) && <span className="mt-1 block text-[11px] text-muted">Self-assessed</span>}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
