import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { canAdmin, requireClient } from "@/lib/authz";
import { deleteClientAction, renameClientAction } from "@/lib/actions/clients";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";

/** Client settings, for an organisation admin: rename or delete the client (12 Dec 2026). */
export default async function ClientSettingsPage({ params }: PageProps<"/clients/[clientId]/settings">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  if (!canAdmin(ctx)) notFound();
  const { client, counts } = await withTenant(ctx, async (tx) => {
    const client = await requireClient(tx, ctx, clientId);
    const where = { clientId: client.id };
    const [systems, documents, evidence, people] = await Promise.all([
      tx.aiSystem.count({ where }),
      tx.document.count({ where }),
      tx.evidenceItem.count({ where }),
      tx.membership.count({ where }),
    ]);
    return { client, counts: { systems, documents, evidence, people } };
  });

  return (
    <>
      <PageHeader crumb="Client" title="Settings" subtitle="Rename the client or delete it with all its data. Only organisation admins see this page." />
      <div className="max-w-2xl space-y-5 p-8">
        <Panel>
          <h2 className="text-[15px] font-semibold text-ink">Client name</h2>
          <p className="mt-1 text-[13px] text-muted">
            Shown in the app, on PDF covers and in PDF file names. PDFs generated from now on carry the new name; versions already generated keep the old
            one. The change is recorded in the audit log.
          </p>
          <form action={renameClientAction.bind(null, client.id)} className="mt-4 flex gap-2">
            <input
              name="name"
              required
              defaultValue={client.name}
              maxLength={200}
              aria-label="Client name"
              className="flex-1 rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px]"
            />
            <Button variant="primary">Rename</Button>
          </form>
        </Panel>

        <Panel className="border-red-800/30">
          <h2 className="text-[15px] font-semibold text-red-900">Delete this client</h2>
          <p className="mt-1 text-[13px] text-muted">
            Permanently deletes {client.name} and everything recorded for it: {counts.systems} AI {counts.systems === 1 ? "system" : "systems"} with their
            classifications and obligations, {counts.evidence} evidence {counts.evidence === 1 ? "item" : "items"} and files, actions, {counts.documents}{" "}
            {counts.documents === 1 ? "document version" : "document versions"} with their PDFs, invitations, and the access of {counts.people} company{" "}
            {counts.people === 1 ? "user" : "users"} (their accounts stay, without access to this client). The audit entries about this data are deleted
            too; one entry remains: the client&apos;s name, who deleted it and when. This cannot be undone.
          </p>
          <form action={deleteClientAction.bind(null, client.id)} className="mt-4 space-y-2">
            <label className="block text-[12.5px] text-ink">
              Type <span className="font-semibold">{client.name}</span> to confirm
              <input
                name="confirm"
                required
                autoComplete="off"
                className="mt-1 block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px]"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-[10px] border border-transparent bg-red-800 px-4 py-2 text-[12.5px] font-semibold text-white shadow-sm transition-colors hover:bg-red-900"
            >
              Delete client and all its data
            </button>
          </form>
        </Panel>
      </div>
    </>
  );
}
