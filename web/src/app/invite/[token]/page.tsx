import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { viewInvitation } from "@/lib/services/invitations";
import { AcceptForm } from "./accept-form";

const ROLE_TEXT = {
  ORG_ADMIN: "as an admin",
  REVIEWER: "as a reviewer",
  COMPANY_USER: "to work on your company's AI Act compliance",
} as const;

const PROBLEM_TEXT = {
  expired: "This invitation link has expired.",
  used: "This invitation has already been accepted.",
  revoked: "This invitation link is no longer valid: it was withdrawn or replaced by a newer one.",
} as const;

/** Public: the page an invitation link opens. */
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const inv = await viewInvitation(token);

  return (
    <AuthShell title="Join Actum">
        {!inv ? (
          <Problem text="This invitation link is not valid. Check that you copied all of it, or ask for a new one." />
        ) : inv.problem ? (
          <Problem text={`${PROBLEM_TEXT[inv.problem]} ${inv.problem === "used" ? "" : `Ask ${inv.invitedByName} for a new one.`}`} signIn={inv.problem === "used"} />
        ) : (
          <>
            <p className="text-[14px] leading-relaxed text-ink">
              {inv.invitedByName} invited you to <strong>{inv.clientName ?? inv.organizationName}</strong> {ROLE_TEXT[inv.role]}
              {inv.clientName ? ` (via ${inv.organizationName})` : ""}.
            </p>
            <p className="mt-2 text-[13px] text-muted">
              {inv.hasAccount ? (
                <>You already have an account for <strong className="text-ink">{inv.email}</strong>. Confirm with its password.</>
              ) : (
                <>Your account will be <strong className="text-ink">{inv.email}</strong>. Choose a password to finish.</>
              )}
            </p>
            <AcceptForm token={token} hasAccount={inv.hasAccount} defaultName={inv.name} />
          </>
        )}
    </AuthShell>
  );
}

function Problem({ text, signIn }: { text: string; signIn?: boolean }) {
  return (
    <div className="space-y-4 text-[14px] text-ink">
      <p>{text}</p>
      {signIn && (
        <Link href="/login" className="inline-block rounded-lg bg-[#c9a227] px-4 py-2 text-[13.5px] font-semibold text-[#17160f] transition-colors hover:bg-[#d5aa4b]">
          Sign in
        </Link>
      )}
    </div>
  );
}
