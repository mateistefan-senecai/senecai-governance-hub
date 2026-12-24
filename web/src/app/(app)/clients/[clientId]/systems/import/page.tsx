import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { requireClient } from "@/lib/authz";
import { aiActApplies } from "@/lib/services/inventory";
import { confirmImportAction, previewImportAction } from "@/lib/actions/import";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { ImportSystemsForm } from "@/components/import-systems-form";

export default async function ImportSystemsPage({ params }: PageProps<"/clients/[clientId]/systems/import">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const client = await withTenant(ctx, (tx) => requireClient(tx, ctx, clientId));
  if (!aiActApplies(client)) redirect(`/clients/${client.id}/applicability`);
  const base = `/clients/${client.id}`;
  return (
    <>
      <PageHeader
        crumb="Step 1 · AI inventory"
        title="Import AI systems from a spreadsheet"
        subtitle="For a long list: fill in the template, one row per system, and upload it. You see every row before anything is saved."
        actions={<Button href={`${base}/inventory`}>Cancel</Button>}
      />
      <div className="p-8">
        <ImportSystemsForm
          templateHref={`${base}/systems/import/template`}
          previewAction={previewImportAction.bind(null, client.id)}
          confirmAction={confirmImportAction.bind(null, client.id)}
        />
      </div>
    </>
  );
}
