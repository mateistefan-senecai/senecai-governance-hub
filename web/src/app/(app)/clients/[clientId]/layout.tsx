import Link from "next/link";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canAdmin, requireClient } from "@/lib/authz";
import { aiActApplies } from "@/lib/services/inventory";
import { ClientNav } from "@/components/client-nav";

export default async function ClientLayout({ children, params }: LayoutProps<"/clients/[clientId]">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const client = await withTenant(ctx, (tx) => requireClient(tx, ctx, clientId));
  const base = `/clients/${client.id}`;
  const open = aiActApplies(client);
  // Why a step is locked, shown under it instead of what it does.
  const lockedHint = client.applicability ? null : "Opens after the applicability check";
  const closedHint = open ? null : client.applicability ? "Closed: the AI Act does not apply" : "Opens after the applicability check";

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 bg-rail px-4 pb-6 pt-5 text-rail-text md:w-[var(--spacing-sidebar)]">
        {ctx.role !== "COMPANY_USER" && (
          <Link href="/clients" className="px-2 text-[13px] text-rail-muted hover:text-rail-text">
            ← All clients
          </Link>
        )}
        <div className="rounded-xl border border-rail-line bg-white/5 p-3.5">
          <p className="font-mono text-[10.5px] tracking-micro-wide text-rail-muted">CLIENT</p>
          <p className="mt-1 font-display text-[17px] font-semibold leading-snug">{client.name}</p>
          {client.pilot && <p className="mt-1.5 inline-block rounded-full border border-gold-light/40 px-2 py-0.5 font-mono text-[10px] tracking-micro-wide text-gold-light">PILOT</p>}
        </div>
        {/* Always computed fresh on the page it opens (a layout is not re-rendered on navigation). */}
        <Link
          href={`${base}/progress`}
          className="group flex items-center justify-between gap-3 rounded-xl bg-gold px-3.5 py-3 text-white shadow-md transition-colors hover:bg-gold-hover"
        >
          <span>
            <span className="block text-[13.5px] font-semibold">Where did I leave off?</span>
            <span className="block text-[11.5px] text-white/80">See your progress and continue</span>
          </span>
          <span aria-hidden="true" className="text-[16px] transition-transform group-hover:translate-x-0.5">
            →
          </span>
        </Link>
        <ClientNav
          items={[
            { href: `${base}/overview`, label: "Overview", hint: lockedHint ?? "Where the company stands", disabled: !client.applicability },
            { href: `${base}/applicability`, label: "About the company", hint: client.applicability ? "Which laws apply" : "Start here" },
            { href: `${base}/inventory`, label: "AI inventory", hint: closedHint ?? "The main workspace: systems and their classification", disabled: !open, primary: true },
            { href: `${base}/obligations`, label: "Obligation mapping", hint: closedHint ?? "What applies to each system, and why", disabled: !open },
            { href: `${base}/gap-assessment`, label: "Evidence & gap assessment", hint: closedHint ?? "What is on file, and the status of each obligation", disabled: !open },
            { href: `${base}/roadmap`, label: "Compliance roadmap", hint: closedHint ?? "Actions from the gap assessment", disabled: !open },
            { href: `${base}/documents`, label: "Documents", hint: closedHint ?? "PDF deliverables and their review", disabled: !open },
            { href: `${base}/team`, label: "Team", hint: "People and invitations" },
            { href: `${base}/audit`, label: "Audit log" },
            ...(canAdmin(ctx) ? [{ href: `${base}/settings`, label: "Settings", hint: "Rename or delete the client" }] : []),
          ]}
        />
        {!open && (
          <p className="mt-auto rounded-xl border border-dashed border-white/15 p-3 text-[12px] leading-relaxed text-rail-muted">
            The inventory opens once the applicability check finds that the AI Act applies.
          </p>
        )}
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
