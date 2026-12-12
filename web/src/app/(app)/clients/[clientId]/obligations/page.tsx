import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { requireClient } from "@/lib/authz";
import { getContentVersion } from "@/lib/content/current";
import { provisionAnchor } from "@/lib/content/links";
import { aiActApplies } from "@/lib/services/inventory";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat-tile";
import { RISK_LABEL, RISK_TONE, ROLE_LABEL, formatDate, obligationCount } from "@/lib/labels";
import type { ContentBundle, Outputs } from "@/lib/content/types";

/**
 * Step 3 for the whole client: the obligations that follow from each
 * system's classification, why each applies and from when, with the article
 * on EUR-Lex. Assessing them is the next step (evidence & gap assessment).
 */
export default async function ObligationMappingPage({ params }: PageProps<"/clients/[clientId]/obligations">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const data = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    if (!aiActApplies(client)) return null;
    const company = await tx.systemObligation.findMany({
      where: { clientId: client.id, systemId: null, active: true },
      orderBy: { obligationKey: "asc" },
    });
    const systems = await tx.aiSystem.findMany({
      where: { clientId: client.id },
      orderBy: { name: "asc" },
      include: {
        systemObligations: { where: { active: true }, orderBy: [{ appliesFrom: "asc" }, { obligationKey: "asc" }] },
        classifications: { where: { isCurrent: true }, select: { status: true, effective: true } },
      },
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
  const all = [...company, ...systems.flatMap((s) => s.systemObligations)];
  const withObligations = systems.filter((s) => s.systemObligations.length > 0).length;
  const unclassified = systems.filter((s) => !s.classifications.length);

  return (
    <>
      <PageHeader
        crumb="Step 3 · Obligation mapping"
        title="Obligation mapping"
        subtitle="The obligations that follow from each system's classification: what each one requires, why it applies and from when. Next, gather the evidence and assess each obligation."
        actions={
          all.length > 0 && (
            <Button variant="gold" href={`${base}/gap-assessment`}>
              Next: evidence & gap assessment →
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-end justify-end gap-10 border-b border-hairline bg-ground px-8 py-4">
        <StatTile label="Obligations" value={obligationCount(all.length, withObligations)} />
        <StatTile label="Company-wide" value={company.length} />
      </div>

      <div className="space-y-8 p-8">
        {unclassified.length > 0 && (
          <p className="rounded-xl border border-gold/30 bg-gold-tint px-4 py-3 text-[13px] text-gold-deep">
            Not classified yet, so without obligations: {unclassified.map((s, i) => (
              <span key={s.id}>
                {i > 0 && ", "}
                <Link href={`${base}/systems/${s.id}/classify`} className="font-semibold underline-offset-2 hover:underline">
                  {s.name}
                </Link>
              </span>
            ))}
            .
          </p>
        )}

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

        {[{ id: "company", name: "Company-wide", risk: null as string | null, obligations: company }]
          .concat(
            systems.map((s) => ({
              id: s.id,
              name: s.name,
              risk: ((s.classifications[0]?.effective as Outputs | undefined)?.riskClass as string | undefined) ?? null,
              obligations: s.systemObligations,
            })),
          )
          .filter((g) => g.obligations.length > 0)
          .map((g) => (
            <section key={g.id}>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <h2 className="text-[16px] font-semibold text-ink">
                  {g.id === "company" ? (
                    g.name
                  ) : (
                    <Link href={`${base}/systems/${g.id}`} className="hover:underline">
                      {g.name}
                    </Link>
                  )}
                </h2>
                {g.risk && <Tag tone={RISK_TONE[g.risk]}>{RISK_LABEL[g.risk] ?? g.risk}</Tag>}
                <span className="text-[12.5px] text-muted">
                  {g.obligations.length} obligation{g.obligations.length === 1 ? "" : "s"}
                  {g.id === "company" && " · duties of the company as a whole, not of a single AI system"}
                </span>
              </div>
              <div className="overflow-hidden rounded-xl border border-hairline bg-surface shadow-sm">
                <ul className="divide-y divide-hairline-light">
                  {g.obligations.map((o) => {
                    const d = def(o);
                    const link = d ? provisionAnchor(d.article) : null;
                    return (
                      <li key={o.id} className="grid gap-x-5 gap-y-1.5 px-5 py-4 md:grid-cols-[120px_minmax(0,1fr)_170px]">
                        <span className="font-mono text-[12px] text-label">
                          {d?.article ?? o.obligationKey}
                          {link && (
                            <a href={link.href} target="_blank" rel="noreferrer" className="mt-1 block font-sans text-[11.5px] font-semibold text-gold-hover hover:underline">
                              EUR-Lex ↗
                            </a>
                          )}
                        </span>
                        <span className="min-w-0">
                          <Link href={`${base}/systems/${g.id}/obligations/${o.id}`} className="block text-[13.5px] font-semibold text-ink hover:underline">
                            {d?.title ?? o.obligationKey}
                          </Link>
                          {d?.summary && <span className="mt-0.5 block text-[12.5px] leading-relaxed text-body">{d.summary}</span>}
                          {d?.appliesBecause && <span className="mt-1 block text-[12px] leading-relaxed text-muted">Why it applies: {d.appliesBecause}</span>}
                        </span>
                        <span className="text-[12.5px] text-body md:text-right">
                          {o.party.split(" & ").map((p) => ROLE_LABEL[p] ?? p).join(" & ")}
                          <span className="block text-muted">{o.appliesFrom ? `From ${formatDate(o.appliesFrom)}` : "—"}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          ))}

        {all.length > 0 && (
          <div className="flex justify-end">
            <Button variant="gold" size="lg" href={`${base}/gap-assessment`}>
              Next: evidence & gap assessment →
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
