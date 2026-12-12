// "Where did I leave off?" (decided 12 Dec 2026): the client's way through the
// workflow, from the company information to the roadmap and the PDF, as an
// ordered list of steps. Each step counts what is done and points to the
// first thing still open, so one button can take the person straight there.
//
// Read-only and deterministic: it only looks at what is recorded.

import type { Tx } from "@/lib/tenant";
import type { ContentBundle } from "@/lib/content/types";
import { getContentVersion, getCurrentContent } from "@/lib/content/current";
import { missingFacts } from "@/lib/content/facts";
import { aiActApplies } from "./inventory";
import { selfAssessmentIsCurrent } from "./documents";

export type StepId = "company" | "systems" | "records" | "classification" | "assessment" | "roadmap" | "report";
export type StepStatus = "done" | "current" | "todo" | "locked";
export type NextTask = { label: string; href: string };

export type Step = {
  id: StepId;
  title: string;
  description: string;
  status: StepStatus;
  /** Items done out of the items this step covers (e.g. 2 of 3 systems classified). */
  done: number;
  total: number;
  /** Extra line under the count, e.g. how many obligations have evidence. */
  detail?: string;
  /** The first open item, where "Continue" takes the person. */
  next?: NextTask;
  /** Where the step lives, for the step's own link. */
  href: string;
};

export type Progress = {
  steps: Step[];
  /** The step the person is on; null when everything is done or the AI Act does not apply. */
  current: Step | null;
  completed: number;
  /** Set when the workflow stops early, e.g. the AI Act does not apply. */
  stopped?: string;
};

type Draft = Omit<Step, "status"> & { complete: boolean };

export async function loadProgress(tx: Tx, clientId: string, isReviewer: boolean): Promise<Progress> {
  const base = `/clients/${clientId}`;
  const client = await tx.client.findUniqueOrThrow({ where: { id: clientId } });
  const content = await getCurrentContent(tx);
  const systems = await tx.aiSystem.findMany({
    where: { clientId },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }],
    include: {
      classifications: { where: { isCurrent: true }, select: { status: true } },
      systemObligations: {
        where: { active: true },
        orderBy: [{ appliesFrom: "asc" }, { obligationKey: "asc" }],
        select: { id: true, obligationKey: true, contentVersion: true, status: true, needsReassessment: true, selfAssessed: true, _count: { select: { evidence: true } } },
      },
    },
  });
  const company = await tx.systemObligation.findMany({
    where: { clientId, systemId: null, active: true },
    orderBy: { obligationKey: "asc" },
    select: { id: true, obligationKey: true, contentVersion: true, status: true, needsReassessment: true, selfAssessed: true, _count: { select: { evidence: true } } },
  });
  const actions = await tx.action.findMany({
    where: { clientId, status: { not: "DONE" }, systemObligation: { active: true } },
    orderBy: [{ phase: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, ownerName: true, dueDate: true },
  });

  const drafts: Draft[] = [];

  // 1. Company information: the applicability check.
  drafts.push({
    id: "company",
    title: "About the company",
    description: "Where the company is, its sectors and how it uses AI: whether the AI Act applies.",
    href: `${base}/applicability`,
    done: client.applicability ? 1 : 0,
    total: 1,
    complete: !!client.applicability,
    next: { label: "Fill in the company information", href: `${base}/applicability` },
  });
  const applies = aiActApplies(client);

  // 2. AI systems in the inventory.
  drafts.push({
    id: "systems",
    title: "AI systems",
    description: "Every AI system the company builds, buys or embeds, in the inventory.",
    href: `${base}/inventory`,
    done: systems.length,
    total: systems.length,
    complete: systems.length > 0,
    detail: systems.length ? `${systems.length} in the inventory · add more at any time` : undefined,
    next: { label: "Add your first AI system", href: `${base}/systems/new` },
  });

  // 3. Complete records: the facts the classification reads.
  const incomplete = systems.filter((s) => missingFacts(content.classification, s).length > 0);
  drafts.push({
    id: "records",
    title: "System records",
    description: "Purpose, owner, supplier, areas of use, who is affected and what each system does.",
    href: `${base}/inventory`,
    done: systems.length - incomplete.length,
    total: systems.length,
    complete: systems.length > 0 && incomplete.length === 0,
    next: incomplete[0] ? { label: `Complete the record of ${incomplete[0].name}`, href: `${base}/systems/${incomplete[0].id}/edit` } : undefined,
  });

  // 4. Classification of each system. A company user moves on from a
  // preliminary result (the obligations already follow from it); a reviewer
  // still has to confirm it.
  const classifyOpen = systems.find((s) => !s.classifications[0] || s.classificationStale);
  const reviewOpen = isReviewer ? systems.find((s) => s.classifications[0]?.status === "PRELIMINARY" && !s.classificationStale) : undefined;
  const classifiedOk = systems.filter(
    (s) => s.classifications[0] && !s.classificationStale && (!isReviewer || s.classifications[0].status !== "PRELIMINARY"),
  ).length;
  const awaiting = systems.filter((s) => s.classifications[0]?.status === "PRELIMINARY" && !s.classificationStale).length;
  drafts.push({
    id: "classification",
    title: "Risk classification",
    description: "The questionnaire for each system: role, prohibited practices, high-risk test, transparency.",
    href: `${base}/inventory`,
    done: classifiedOk,
    total: systems.length,
    complete: systems.length > 0 && classifiedOk === systems.length,
    detail: awaiting ? `${awaiting} awaiting ${isReviewer ? "your" : "the reviewer's"} confirmation` : undefined,
    next: classifyOpen
      ? {
          label: `${classifyOpen.classifications[0] ? "Reclassify" : "Classify"} ${classifyOpen.name}`,
          href: `${base}/systems/${classifyOpen.id}/classify`,
        }
      : reviewOpen
        ? { label: `Review the classification of ${reviewOpen.name}`, href: `${base}/systems/${reviewOpen.id}` }
        : undefined,
  });

  // 5. Evidence and assessment of each obligation. Done once assessed and not
  // changed since; for a reviewer, also confirmed (not only self-assessed).
  const bundles = new Map<string, ContentBundle>([[content.version, content]]);
  const obligations = [
    ...company.map((o) => ({ ...o, scope: "company", scopeName: "Company-wide" })),
    ...systems.flatMap((s) => s.systemObligations.map((o) => ({ ...o, scope: s.id, scopeName: s.name }))),
  ];
  for (const o of obligations) if (!bundles.has(o.contentVersion)) bundles.set(o.contentVersion, await getContentVersion(tx, o.contentVersion));
  const isOpen = (o: (typeof obligations)[number]) =>
    o.status === "NOT_ASSESSED" || o.needsReassessment || (isReviewer && o.selfAssessed);
  const firstOpen = obligations.find(isOpen);
  const withEvidence = obligations.filter((o) => o._count.evidence > 0).length;
  const selfCount = obligations.filter((o) => o.selfAssessed && o.status !== "NOT_ASSESSED").length;
  const article = (o: (typeof obligations)[number]) =>
    bundles.get(o.contentVersion)?.obligations.find((d) => d.key === o.obligationKey)?.article ?? o.obligationKey;
  drafts.push({
    id: "assessment",
    title: "Evidence & gap assessment",
    description: "For each obligation: the evidence on file, then compliant, partial or gap, and why.",
    href: `${base}/gap-assessment`,
    done: obligations.filter((o) => !isOpen(o)).length,
    total: obligations.length,
    complete: obligations.length > 0 && !firstOpen,
    detail: [
      obligations.length ? `${withEvidence} of ${obligations.length} with evidence on file` : null,
      selfCount ? `${selfCount} self-assessed${isReviewer ? ", to confirm" : ", awaiting the reviewer"}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || undefined,
    next: firstOpen
      ? {
          label: `${
            firstOpen.status === "NOT_ASSESSED"
              ? firstOpen._count.evidence
                ? "Assess"
                : "Add evidence and assess"
              : firstOpen.needsReassessment
                ? "Re-assess"
                : "Confirm the self-assessment of"
          } ${article(firstOpen)} · ${firstOpen.scopeName}`,
          href: `${base}/systems/${firstOpen.scope}/obligations/${firstOpen.id}#${firstOpen.status === "NOT_ASSESSED" && !firstOpen._count.evidence ? "evidence" : "assessment"}`,
        }
      : undefined,
  });

  // 6. Roadmap: every open action has an owner and a deadline.
  const unplanned = actions.filter((a) => !a.ownerName || !a.dueDate);
  drafts.push({
    id: "roadmap",
    title: "Compliance roadmap",
    description: "An owner and a deadline for every action that closes a gap.",
    href: `${base}/roadmap`,
    done: actions.length - unplanned.length,
    total: actions.length,
    complete: unplanned.length === 0,
    detail: actions.length ? undefined : "No open actions",
    next: unplanned[0] ? { label: `Set an owner and a deadline for "${unplanned[0].title}"`, href: `${base}/roadmap#${unplanned[0].id}` } : undefined,
  });

  // 7. The report: the self-assessment PDF (company user), the reviewed
  // deliverables (reviewer). Checked only once everything before is done.
  const ready = drafts.every((d) => d.complete);
  let reportDone = false;
  if (ready && applies) {
    if (isReviewer) {
      const latest = await tx.document.findFirst({ where: { clientId, kind: "GAP_ASSESSMENT" }, orderBy: { version: "desc" } });
      reportDone = !!latest && latest.state === "RELEASED" && !latest.outdated;
    } else {
      reportDone = await selfAssessmentIsCurrent(tx, clientId);
    }
  }
  drafts.push({
    id: "report",
    title: isReviewer ? "Reviewed deliverables" : "Self-assessment PDF",
    description: isReviewer
      ? "Generate, approve and release the gap assessment and the other PDFs."
      : "Download the self-assessment built from your answers. Your reviewer issues the reviewed version.",
    href: isReviewer ? `${base}/documents` : `${base}/documents#self-assessment`,
    done: reportDone ? 1 : 0,
    total: 1,
    complete: reportDone,
    next: isReviewer
      ? { label: "Generate and release the gap assessment PDF", href: `${base}/documents#GAP_ASSESSMENT` }
      : { label: "Download your self-assessment PDF", href: `${base}/documents/self-assessment` },
  });

  // Statuses: everything up to the first incomplete step is done; that one is
  // current; the rest wait. If the AI Act does not apply, the workflow stops
  // after the company information.
  let currentIndex = drafts.findIndex((d) => !d.complete);
  let stopped: string | undefined;
  if (client.applicability && !applies) {
    currentIndex = -1;
    stopped = "The applicability check found that the AI Act does not apply, so there is nothing further to fill in.";
  }
  const steps: Step[] = drafts.map(({ complete, ...d }, i) => {
    let status: StepStatus;
    if (stopped) status = i === 0 ? "done" : "locked";
    else if (!client.applicability && i > 0) status = "locked";
    else if (i === currentIndex) status = "current";
    // Ahead of the current step, only a step with something in it counts as
    // done (an empty roadmap before any assessment is not "done").
    else if (complete && (currentIndex < 0 || i < currentIndex || d.total > 0)) status = "done";
    else status = "todo";
    return { ...d, next: complete ? undefined : d.next, status };
  });
  const current = currentIndex >= 0 ? steps[currentIndex] : null;
  return { steps, current, completed: steps.filter((s) => s.status === "done").length, stopped };
}
