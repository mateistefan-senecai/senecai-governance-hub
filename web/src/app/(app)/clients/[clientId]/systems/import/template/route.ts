import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { clientWhere } from "@/lib/authz";
import { getCurrentContent } from "@/lib/content/current";
import { systemFormFacts } from "@/lib/content/facts";
import { buildTemplate } from "@/lib/import/xlsx";

/**
 * The spreadsheet template for importing AI systems: the inventory form's
 * columns, with the options of the current legal content. Another tenant's
 * client is a plain 404.
 */
export async function GET(_req: Request, ctx: RouteContext<"/clients/[clientId]/systems/import/template">) {
  const { clientId } = await ctx.params;
  const session = await getCtx();
  const facts = await withTenant(session, async (tx) => {
    const client = await tx.client.findFirst({ where: { AND: [{ id: clientId }, clientWhere(session)] } });
    if (!client) return null;
    return systemFormFacts((await getCurrentContent(tx)).classification);
  });
  if (!facts) return new Response("Not found", { status: 404 });
  const bytes = await buildTemplate(facts);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": 'attachment; filename="Actum_AI-systems_import-template.xlsx"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
