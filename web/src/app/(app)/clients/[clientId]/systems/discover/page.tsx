import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { requireClient } from "@/lib/authz";
import { aiActApplies } from "@/lib/services/inventory";
import { addDiscoveredAction, discoverSystemsAction } from "@/lib/actions/prefill";
import { prefillConfigured } from "@/lib/prefill/claude";
import { getCurrentContent } from "@/lib/content/current";
import { formOptions } from "@/lib/prefill/draft";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { DiscoverSystemsForm } from "@/components/discover-systems-form";

export default async function DiscoverSystemsPage({ params }: PageProps<"/clients/[clientId]/systems/discover">) {
  const { clientId } = await params;
  const ctx = await getCtx();
  const { client, options } = await withTenant(ctx, async (tx) => ({
    client: await requireClient(tx, ctx, clientId),
    options: formOptions((await getCurrentContent(tx)).classification),
  }));
  if (!aiActApplies(client)) redirect(`/clients/${client.id}/applicability`);
  const base = `/clients/${client.id}`;
  return (
    <>
      <PageHeader
        crumb="Step 1 · AI inventory"
        title="Find AI systems on the company's website"
        subtitle="Give the website: we read a few of its pages and propose the AI systems they point to. You choose which to add."
        actions={<Button href={`${base}/inventory`}>Cancel</Button>}
      />
      <div className="p-8">
        {prefillConfigured() ? (
          <DiscoverSystemsForm
            discoverAction={discoverSystemsAction.bind(null, client.id)}
            addAction={addDiscoveredAction.bind(null, client.id)}
            labels={{ origin: options.origin, areas: options.areas }}
          />
        ) : (
          <p className="max-w-2xl rounded-xl border border-hairline bg-panel px-5 py-4 text-[13px] text-muted">
            This needs the AI pre-fill, which is not switched on for this platform yet. Add systems one by one or import a spreadsheet.
          </p>
        )}
      </div>
    </>
  );
}
