import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canReview, requireClient } from "@/lib/authz";
import { getContentVersion } from "@/lib/content/current";
import { aiActApplies } from "@/lib/services/inventory";
import { completeness, percent } from "@/lib/services/evidence";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import { StatTile } from "@/components/ui/stat-tile";
import { ProgressBar } from "@/components/ui/progress-bar";
import { OBLIGATION_STATUS_LABEL, OBLIGATION_STATUS_TONE } from "@/lib/labels";
import type { ContentBundle } from "@/lib/content/types";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "missing", label: "Evidence missing" },
  { id: "rating", label: "Awaiting rating" },
  { id: "complete", label: "Complete" },
] as const;

/**
 * Step 4 for the whole client: for every obligation that applies, how much of
 * the expected evidence is on file and what still needs rating. Evidence is
 * added on each obligation's page.
 */
export default async function EvidencePage({ params, searchParams }: PageProps<"/clients/[clientId]/evidence">) {
  const { clientId } = await params;
  const filter = String((await searchParams).show ?? "all");
  const ctx = await getCtx();
  const data = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    if (!aiActApplies(client)) return null;
    const include = { evidence: { select: { requirement: true, quality: true } } } as const;
    const company = await tx.systemObligation.findMany({
      where: { clientId: client.id, systemId: null, active: true },
      orderBy: { obligationKey: "asc" },
      include,
    });
    const systems = await tx.aiSystem.findMany({
      where: { clientId: client.id },
      orderBy: { name: "asc" },
      include: { systemObligations: { where: { active: true }, orderBy: [{ appliesFrom: "asc" }, { obligationKey: "asc" }], include } },
    });
    const versions = [...new Set([...company, ...systems.flatMap((s) => s.systemObligations)].map((o) => o.contentVersion))];
    const bundles = new Map<string, ContentBundle>();
    for (const v of versions) bundles.set(v, await getContentVersion(tx, v));
    return { company, systems, bundles };
  });
  if (!data) redirect(`/clients/${clientId}/applicability`);
  const { company, systems, bundles } = data;
  const base = `/clients/${clientId}`;

  type O = (typeof company)[number];
  const def = (o: O) => bundles.get(o.contentVersion)?.obligations.find((d) => d.key === o.obligationKey);
  const partsOf = (o: O) => completeness(def(o)?.evidenceExpected ?? [], o.evidence);
  const awaiting = (o: O) => o.evidence.filter((e) => !e.quality).length;
  const all = [...company, ...systems.flatMap((s) => s.systemObligations)];
  const matches = (o: O) => {
    const p = partsOf(o);
    if (filter === "missing") return p.provided < p.expected;
    if (filter === "rating") return awaiting(o) > 0;
    if (filter === "complete") return p.expected > 0 && p.provided === p.expected;
    return true;
  };
  const items = all.reduce((n, o) => n + o.evidence.length, 0);
  const toRate = all.reduce((n, o) => n + awaiting(o), 0);

  return (
    <>
      <PageHeader
        crumb="Step 4 · Evidence"
        title="Evidence"
        subtitle="For every obligation that applies, the evidence the law expects and what is on file. Open an obligation to add a file, a link or a note; a reviewer rates each item, and the ratings feed the gap assessment."
      />
      <div className="flex flex-wrap items-end justify-end gap-10 border-b border-hairline bg-ground px-8 py-4">
        <StatTile label="Obligations" value={all.length} />
        <StatTile label="Evidence items" value={items} />
        <StatTile label="Awaiting rating" value={toRate} />
        <div className="w-44">
          <p className="text-right font-narrow text-[10px] font-semibold uppercase tracking-micro-wide text-label">Evidence complete</p>
          <div className="mt-1.5">
            <ProgressBar percent={percent(all.map(partsOf))} showLabel />
          </div>
        </div>
      </div>

      <div className="space-y-8 p-8">
        {canReview(ctx) && toRate > 0 && (
          <p className="rounded-xl border border-gold/30 bg-gold-tint px-4 py-3 text-[13px] text-gold-deep">
            {toRate} evidence item{toRate === 1 ? "" : "s"} waiting for your rating.{" "}
            <Link href={`${base}/evidence?show=rating`} className="font-semibold underline-offset-2 hover:underline">
              Show them →
            </Link>
          </p>
        )}
        <nav aria-label="Filter" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.id}
              href={f.id === "all" ? `${base}/evidence` : `${base}/evidence?show=${f.id}`}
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

        {[{ id: "company", name: "Company-wide", obligations: company }]
          .concat(systems.map((s) => ({ id: s.id, name: s.name, obligations: s.systemObligations })))
          .filter((g) => g.obligations.length > 0)
          .map((g) => {
            const shown = g.obligations.filter(matches);
            if (!shown.length) return null;
            return (
              <section key={g.id}>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
                  <h2 className="text-[16px] font-semibold text-ink">{g.name}</h2>
                  <div className="w-44">
                    <ProgressBar percent={percent(g.obligations.map(partsOf))} showLabel />
                  </div>
                </div>
                <div className="overflow-hidden rounded-xl border border-hairline bg-surface shadow-sm">
                  <ul className="divide-y divide-hairline-light">
                    {shown.map((o) => {
                      const d = def(o);
                      const p = partsOf(o);
                      const missing = (d?.evidenceExpected ?? []).filter((r) => !o.evidence.some((e) => e.requirement === r && e.quality !== "INSUFFICIENT"));
                      const pending = awaiting(o);
                      return (
                        <li key={o.id}>
                          <Link
                            href={`${base}/systems/${g.id}/obligations/${o.id}#evidence`}
                            className="grid gap-x-5 gap-y-1 px-5 py-3.5 hover:bg-row-hover md:grid-cols-[110px_minmax(0,1fr)_120px_120px]"
                          >
                            <span className="font-mono text-[12px] text-label">{d?.article ?? o.obligationKey}</span>
                            <span className="min-w-0">
                              <span className="block text-[13.5px] font-medium text-ink">{d?.title ?? o.obligationKey}</span>
                              <span className="block text-[12px] text-muted">
                                {missing.length ? `Missing: ${missing.join(" · ")}` : "Every expected item has evidence."}
                                {pending > 0 && ` · ${pending} awaiting rating`}
                              </span>
                            </span>
                            <span className="text-[13px] tabular-nums text-ink">
                              {p.provided} of {p.expected}
                            </span>
                            <span className="md:text-right">
                              <Tag tone={OBLIGATION_STATUS_TONE[o.status]}>{OBLIGATION_STATUS_LABEL[o.status]}</Tag>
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
