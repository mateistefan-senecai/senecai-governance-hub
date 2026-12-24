import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { requireClient, requireSystem } from "@/lib/authz";
import type { FormValues } from "@/components/system-form";
import { createSystemAction } from "@/lib/actions/systems";
import { PageHeader } from "@/components/ui/page-header";
import { NewSystemForm } from "@/components/new-system-form";
import { prefillSystemAction } from "@/lib/actions/prefill";
import { prefillConfigured } from "@/lib/prefill/claude";
import { getCurrentContent } from "@/lib/content/current";
import { suggestedAreas, systemFormFacts } from "@/lib/content/facts";
import type { Answers } from "@/lib/content/types";

export default async function NewSystemPage({ params, searchParams }: PageProps<"/clients/[clientId]/systems/new">) {
  const { clientId } = await params;
  const from = (await searchParams).from;
  const ctx = await getCtx();
  const { client, content, source } = await withTenant(ctx, async (tx) => ({
    client: await requireClient(tx, ctx, clientId),
    content: await getCurrentContent(tx),
    // "Duplicate": a system of the same client (requireSystem checks the tenant and the client).
    source: typeof from === "string" && from ? (await requireSystem(tx, ctx, clientId, from)).system : null,
  }));
  // Everything but the name, which the new system must have of its own. Never the classification.
  const copy = source
    ? {
        fromId: source.id,
        fromName: source.name,
        values: { ...source, name: "" } as FormValues,
      }
    : undefined;
  return (
    <>
      <PageHeader
        crumb="Step 1 · AI inventory"
        title={copy ? `Add a system like ${copy.fromName}` : "Add an AI system"}
        subtitle="Record the system first; classification follows right after."
      />
      <div className="p-8">
        <NewSystemForm
          action={createSystemAction.bind(null, client.id)}
          prefillAction={prefillSystemAction.bind(null, client.id)}
          prefillEnabled={prefillConfigured()}
          cancelHref={`/clients/${client.id}/inventory`}
          facts={systemFormFacts(content.classification)}
          suggestedAreas={suggestedAreas(content.applicability, client.profile as Answers | null)}
          copy={copy}
        />
      </div>
    </>
  );
}
