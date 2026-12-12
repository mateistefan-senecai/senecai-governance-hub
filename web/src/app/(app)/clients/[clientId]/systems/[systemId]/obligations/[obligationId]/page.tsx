import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canReview, requireClient, requireSystem } from "@/lib/authz";
import { getContentVersion } from "@/lib/content/current";
import { resolveDateKey } from "@/lib/content/engine";
import { assessObligationAction, setObligationOwner } from "@/lib/actions/systems";
import { addEvidenceAction, rateEvidenceAction, removeEvidenceAction } from "@/lib/actions/evidence";
import { ACCEPTED_EXTENSIONS, OTHER_REQUIREMENT, completeness, proposeStatus } from "@/lib/services/evidence";
import { EvidenceForm } from "@/components/evidence-form";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { Citation } from "@/components/ui/citation";
import { ObligationExplainer } from "@/components/obligation-explainer";
import { provisionAnchor } from "@/lib/content/links";
import {
  ACTION_STATUS_LABEL,
  EFFORT_LABEL,
  EVIDENCE_QUALITY_LABEL,
  EVIDENCE_QUALITY_TONE,
  OBLIGATION_STATUS_LABEL,
  OBLIGATION_STATUS_TONE,
  ROLE_LABEL,
  formatDate,
} from "@/lib/labels";
import type { Outputs } from "@/lib/content/types";

/**
 * One obligation on one system, laid out as the six linked parts of the
 * obligation-to-evidence engine (spec §5): how the company knows it is met,
 * from the legal basis to the evidence to the reviewer's reasoning.
 */
export default async function ObligationPage({
  params,
}: PageProps<"/clients/[clientId]/systems/[systemId]/obligations/[obligationId]">) {
  const { clientId, systemId, obligationId } = await params;
  const ctx = await getCtx();
  const data = await withTenant(ctx, async (tx) => {
    // "company" addresses a company-level obligation (e.g. AI literacy, Art. 4).
    const isCompany = systemId === "company";
    const client = await requireClient(tx, ctx, clientId);
    const system = isCompany ? null : (await requireSystem(tx, ctx, clientId, systemId)).system;
    const so = await tx.systemObligation.findFirst({
      where: isCompany ? { id: obligationId, clientId: client.id, systemId: null } : { id: obligationId, systemId },
      include: { actions: true, evidence: { orderBy: { createdAt: "asc" } } },
    });
    if (!so) notFound();
    const bundle = await getContentVersion(tx, so.contentVersion);
    const current = isCompany ? null : await tx.classification.findFirst({ where: { systemId, isCurrent: true } });
    const assessor = so.assessedById ? await tx.user.findUnique({ where: { id: so.assessedById } }) : null;
    return { system, so, bundle, current, assessor };
  });
  const { system, so, bundle, current, assessor } = data;
  const def = bundle.obligations.find((o) => o.key === so.obligationKey);
  if (!def) notFound();
  const action = so.actions[0];
  const dateDef = bundle.dates[resolveDateKey(def.appliesFrom, (current?.effective as Outputs | undefined) ?? {})];
  const isReviewer = canReview(ctx);
  const systemHref = system ? `/clients/${clientId}/systems/${systemId}` : `/clients/${clientId}/gap-assessment`;
  const scopeName = system?.name ?? "Company-wide";
  const evidence = so.evidence;
  const groups = [...def.evidenceExpected, OTHER_REQUIREMENT]
    .map((r) => ({ requirement: r, items: evidence.filter((e) => e.requirement === r) }))
    .filter((g) => g.requirement !== OTHER_REQUIREMENT || g.items.length);
  const done = completeness(def.evidenceExpected, evidence);
  const proposal = evidence.length ? proposeStatus(def.evidenceExpected, evidence) : null;
  const base = `/clients/${clientId}`;

  return (
    <>
      <PageHeader
        crumb={`${def.article} · ${scopeName}`}
        title={def.title}
        actions={<Button href={systemHref}>← {system ? system.name : "Gap assessment"}</Button>}
      />
      {!so.active && (
        <div className="border-b border-hairline bg-panel px-8 py-3 text-[13px] text-muted">
          After the latest classification this obligation no longer applies{system ? " to the system" : ""}. Its record is kept for history.
        </div>
      )}
      {so.needsReassessment && (
        <div className="border-b border-hairline bg-gold-tint px-8 py-3 text-[13px] text-gold-deep">
          Something changed after this obligation was assessed: the system, its classification or the evidence. Review the assessment again.
        </div>
      )}

      <div className="grid max-w-6xl gap-5 p-8 lg:grid-cols-2">
        <Part n={1} title="Legal basis and why it applies" wide>
          <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">In plain terms</p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-body">{def.summary}</p>
          <p className="mt-3 text-[13px] text-ink">
            <span className="font-semibold">Why it applies here: </span>
            {so.rationale}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            <Citation>{def.article}</Citation>
            <span>
              Applies from <strong className="text-ink">{formatDate(so.appliesFrom)}</strong>
              {dateDef && ` (${dateDef.provision})`}
            </span>
          </div>
          {dateDef?.note && <p className="mt-2 text-[12px] leading-relaxed text-gold-deep">{dateDef.note}</p>}
          {provisionAnchor(def.article) && (
            <a
              href={provisionAnchor(def.article)!.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-gold-hover underline-offset-2 hover:underline"
            >
              Read {provisionAnchor(def.article)!.label} in full (official text, EUR-Lex) ↗
            </a>
          )}
          <p className="mt-3 text-[11.5px] text-label">Legal content {so.contentVersion}</p>
        </Part>
        {def.explainer && <ObligationExplainer explainer={def.explainer} />}

        <Part n={2} title="Responsible party and accountable owner">
          <p className="text-[13.5px] text-ink">
            The company carries this duty as{" "}
            <strong>{so.party.split(" & ").map((p) => ROLE_LABEL[p] ?? p).join(" and ").toLowerCase()}</strong>.
          </p>
          <form action={setObligationOwner.bind(null, clientId, systemId, so.id)} className="mt-3 flex gap-2">
            <label htmlFor="ownerName" className="sr-only">
              Accountable owner
            </label>
            <input
              id="ownerName"
              name="ownerName"
              defaultValue={so.ownerName ?? ""}
              placeholder={system ? `Accountable person, e.g. ${system.ownerName}` : "Accountable person, e.g. the HR or compliance lead"}
              className="flex-1 rounded-lg border border-hairline bg-surface px-3 py-1.5 text-[13px]"
            />
            <Button size="sm">Save owner</Button>
          </form>
        </Part>

        <Part n={3} title="Evidence required">
          <p className="mb-2 text-[12.5px] text-muted">
            What would show that this obligation is implemented · <strong className="text-ink">{done.provided} of {done.expected}</strong> provided
          </p>
          <ul className="space-y-2">
            {def.evidenceExpected.map((e) => {
              const items = evidence.filter((i) => i.requirement === e);
              const best = items.some((i) => i.quality === "SUFFICIENT")
                ? "SUFFICIENT"
                : items.some((i) => i.quality === "PARTIAL")
                  ? "PARTIAL"
                  : items.some((i) => !i.quality)
                    ? "PENDING"
                    : items.length
                      ? "INSUFFICIENT"
                      : "MISSING";
              return (
                <li key={e} className="flex items-start justify-between gap-3 text-[13px] text-ink">
                  <span className="flex gap-2">
                    <span className={best === "SUFFICIENT" ? "text-gold" : "text-hairline"}>{best === "SUFFICIENT" ? "✓" : "▪"}</span>
                    {e}
                  </span>
                  <span className="shrink-0">
                    {best === "MISSING" ? (
                      <Tag tone="muted">Missing</Tag>
                    ) : best === "PENDING" ? (
                      <Tag tone="muted">Awaiting rating</Tag>
                    ) : (
                      <Tag tone={EVIDENCE_QUALITY_TONE[best]}>{EVIDENCE_QUALITY_LABEL[best]}</Tag>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Part>

        <Part n={4} title="Evidence provided" id="evidence" wide>
          {groups.every((g) => !g.items.length) ? (
            <p className="text-[13px] text-muted">Nothing yet. Add a file, a link or a note for each expected item below.</p>
          ) : (
            <div className="space-y-4">
              {groups
                .filter((g) => g.items.length)
                .map((g) => (
                  <div key={g.requirement}>
                    <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">{g.requirement}</p>
                    <ul className="mt-1.5 divide-y divide-hairline-light rounded-lg border border-hairline">
                      {g.items.map((item) => (
                        <li key={item.id} className="space-y-2 px-4 py-3 text-[13px]">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              {item.kind === "FILE" ? (
                                <a href={`${base}/evidence/${item.id}/file`} className="font-semibold text-ink underline-offset-2 hover:text-gold-hover hover:underline">
                                  {item.title} ↓
                                </a>
                              ) : item.kind === "LINK" ? (
                                <a href={item.url!} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline-offset-2 hover:text-gold-hover hover:underline">
                                  {item.title} ↗
                                </a>
                              ) : (
                                <span className="font-semibold text-ink">{item.title}</span>
                              )}
                              <span className="mt-0.5 block text-[12px] text-muted">
                                {item.kind === "FILE" ? `${item.fileName} · ${Math.max(1, Math.round((item.byteSize ?? 0) / 1024))} KB · ` : item.kind === "LINK" ? "Link · " : "Note · "}
                                added by {item.addedByName}, {formatDate(item.createdAt)}
                              </span>
                              {item.note && <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-body">{item.note}</p>}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {item.quality ? <Tag tone={EVIDENCE_QUALITY_TONE[item.quality]}>{EVIDENCE_QUALITY_LABEL[item.quality]}</Tag> : <Tag tone="muted">Awaiting rating</Tag>}
                              {(isReviewer || item.addedById === ctx.userId) && so.active && (
                                <form action={removeEvidenceAction.bind(null, clientId, systemId, so.id, item.id)}>
                                  <Button size="sm">Remove</Button>
                                </form>
                              )}
                            </div>
                          </div>
                          {item.quality && (item.qualityComment || item.reviewedByName) && (
                            <p className="text-[12.5px] text-muted">
                              {item.qualityComment && <>&ldquo;{item.qualityComment}&rdquo; · </>}
                              {item.reviewedByName}, {formatDate(item.reviewedAt)}
                            </p>
                          )}
                          {isReviewer && so.active && (
                            <form action={rateEvidenceAction.bind(null, clientId, systemId, so.id, item.id)} className="flex flex-wrap items-center gap-2 rounded-md bg-panel px-3 py-2">
                              <span className="text-[12px] font-semibold text-ink">Rate:</span>
                              {(["SUFFICIENT", "PARTIAL", "INSUFFICIENT"] as const).map((q) => (
                                <label key={q} className="flex items-center gap-1 text-[12.5px]">
                                  <input type="radio" name="quality" value={q} required defaultChecked={item.quality === q} className="accent-[var(--color-gold)]" />
                                  {EVIDENCE_QUALITY_LABEL[q]}
                                </label>
                              ))}
                              <input
                                name="comment"
                                defaultValue={item.qualityComment ?? ""}
                                placeholder="Comment (required unless sufficient)"
                                className="min-w-[200px] flex-1 rounded-md border border-hairline bg-surface px-2 py-1 text-[12.5px]"
                              />
                              <Button size="sm">Save rating</Button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          )}
          {so.active && (
            <div className="mt-5 border-t border-hairline pt-4">
              <h3 className="mb-3 text-[14px] font-semibold text-ink">Add evidence</h3>
              <EvidenceForm
                action={addEvidenceAction.bind(null, clientId, systemId, so.id)}
                requirements={def.evidenceExpected}
                accept={ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(",")}
                initialRequirement={def.evidenceExpected.find((r) => !evidence.some((i) => i.requirement === r))}
              />
            </div>
          )}
        </Part>

        <Part n={5} title={isReviewer ? "Assessment and reviewer rationale" : "Your assessment"} id="assessment">
          <div className="flex flex-wrap items-center gap-3">
            <Tag tone={OBLIGATION_STATUS_TONE[so.status]}>{OBLIGATION_STATUS_LABEL[so.status]}</Tag>
            {so.selfAssessed && so.status !== "NOT_ASSESSED" && <Tag tone="muted">Self-assessed · not yet confirmed by a reviewer</Tag>}
            {assessor && (
              <span className="text-[12px] text-muted">
                by {assessor.name}, {formatDate(so.assessedAt)}
              </span>
            )}
          </div>
          {so.statusRationale && <p className="mt-2 text-[13px] leading-relaxed text-body">“{so.statusRationale}”</p>}
          {proposal && (
            <p className="mt-3 rounded-md bg-panel px-3 py-2 text-[12.5px] text-ink">
              <span className="font-semibold">The evidence suggests: {OBLIGATION_STATUS_LABEL[proposal]}</span>
              <span className="block text-muted">
                {proposal === "COMPLIANT"
                  ? "Every expected item has evidence rated sufficient."
                  : proposal === "PARTIAL"
                    ? "Some evidence is on file, but not every expected item is rated sufficient."
                    : "No usable evidence on file yet."}{" "}
                {isReviewer ? "Confirm or change it below." : "Use it for your own assessment below; your reviewer confirms the status."}
              </span>
            </p>
          )}
          {so.active && (
            <form action={assessObligationAction.bind(null, clientId, systemId, so.id)} className="mt-4 space-y-3 border-t border-hairline pt-4">
              {!isReviewer && (
                <p className="text-[12.5px] leading-relaxed text-muted">
                  Assess for yourself whether the company meets this obligation. It is saved as a <strong className="text-ink">self-assessment</strong>:
                  it feeds your roadmap and your self-assessment PDF straight away, and your reviewer confirms or changes it.
                </p>
              )}
              <fieldset className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                <legend className="sr-only">Status</legend>
                {(["COMPLIANT", "PARTIAL", "GAP"] as const).map((s) => (
                  <label key={s} className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="status"
                      value={s}
                      required
                      defaultChecked={so.status === "NOT_ASSESSED" ? proposal === s : so.status === s}
                      className="accent-[var(--color-gold)]"
                    />
                    {OBLIGATION_STATUS_LABEL[s]}
                  </label>
                ))}
              </fieldset>
              <label className="block text-[12.5px]">
                <span className="font-semibold text-ink">Rationale</span>
                <span className="block text-muted">
                  {isReviewer
                    ? "Required to mark it compliant. Say what you relied on: the evidence above, the interview, or why no evidence is needed."
                    : "Required to mark it compliant. Say how the company meets it: the evidence above, how it works in practice, or what is still missing."}
                </span>
                <textarea
                  name="rationale"
                  rows={3}
                  defaultValue={so.statusRationale ?? ""}
                  className="mt-1 block w-full rounded-md border border-hairline bg-surface px-2 py-1.5 text-[13px]"
                />
              </label>
              <Button variant="primary" size="sm">
                {isReviewer ? (so.selfAssessed && so.status !== "NOT_ASSESSED" ? "Confirm assessment" : "Save assessment") : "Save self-assessment"}
              </Button>
            </form>
          )}
        </Part>

        <Part n={6} title="Corrective action">
          {action ? (
            <div>
              <p className="text-[13.5px] font-medium text-ink">{action.title}</p>
              <p className="mt-1 text-[12.5px] text-muted">
                {action.type === "LEGAL" ? "Legal" : "Technical"} · {EFFORT_LABEL[action.effort]} effort · Phase {action.phase} ·{" "}
                {ACTION_STATUS_LABEL[action.status]}
              </p>
              <Link href={`/clients/${clientId}/roadmap#${action.id}`} className="mt-2 inline-block text-[12.5px] font-semibold text-gold-hover hover:underline">
                Open in the roadmap →
              </Link>
            </div>
          ) : (
            <p className="text-[13px] text-muted">
              {so.status === "COMPLIANT"
                ? "None needed: the obligation is met."
                : "An action is created when the obligation is assessed as partial or gap."}
            </p>
          )}
        </Part>
      </div>
    </>
  );
}

function Part({ n, title, children, muted, wide, id }: { n: number; title: string; children: ReactNode; muted?: boolean; wide?: boolean; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-6 rounded-xl border border-hairline p-5 shadow-sm ${muted ? "bg-panel" : "bg-surface"} ${wide ? "lg:col-span-2" : ""}`}>
      <p className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-gold-hover">{n} of 6</p>
      <h2 className="mb-3 text-[15px] font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}
