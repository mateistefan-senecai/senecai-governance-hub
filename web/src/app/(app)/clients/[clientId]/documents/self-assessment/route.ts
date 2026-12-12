import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { clientWhere } from "@/lib/authz";
import { renderSelfAssessment } from "@/lib/services/documents";
import { ValidationError } from "@/lib/services/classification";

/**
 * Downloads the self-assessment PDF: the gap assessment as it stands now,
 * marked as not reviewed by a specialist. Anyone with access to the client may
 * generate it, company users included. Another tenant's client is a plain 404.
 */
export async function GET(_req: Request, ctx: RouteContext<"/clients/[clientId]/documents/self-assessment">) {
  const { clientId } = await ctx.params;
  const session = await getCtx();
  let result;
  try {
    result = await withTenant(session, async (tx) => {
      const client = await tx.client.findFirst({ where: { AND: [{ id: clientId }, clientWhere(session)] } });
      if (!client) return null;
      return renderSelfAssessment(tx, { userId: session.userId, userName: session.userName, orgId: session.orgId, role: session.role }, client.id);
    });
  } catch (e) {
    if (e instanceof ValidationError) return new Response(e.message, { status: 409 });
    throw e;
  }
  if (!result) return new Response("Not found", { status: 404 });

  const slug = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");
  const filename = `${slug(result.clientName)}_Self-assessment_${result.generatedAt.toISOString().slice(0, 10)}.pdf`;
  return new Response(Buffer.from(result.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(result.bytes.byteLength),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
