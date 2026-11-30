import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { clientWhere } from "@/lib/authz";
import { readEvidenceFile } from "@/lib/services/evidence";

/**
 * Downloads one evidence file. Row-level security keeps other tenants out;
 * the client must be one this person may see. Anything else is a plain 404.
 */
export async function GET(_req: Request, ctx: RouteContext<"/clients/[clientId]/evidence/[evidenceId]/file">) {
  const { clientId, evidenceId } = await ctx.params;
  const session = await getCtx();
  const found = await withTenant(session, async (tx) => {
    const client = await tx.client.findFirst({ where: { AND: [{ id: clientId }, clientWhere(session)] } });
    if (!client) return null;
    return readEvidenceFile(tx, client.id, evidenceId);
  });
  if (!found) return new Response("Not found", { status: 404 });
  const name = (found.item.fileName ?? "evidence").replace(/["\\\r\n]/g, "_");
  return new Response(Buffer.from(found.bytes), {
    headers: {
      // Always a download, never rendered in the Hub's origin.
      "Content-Type": "application/octet-stream",
      "Content-Length": String(found.bytes.byteLength),
      "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
