import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { viewPasswordReset } from "@/lib/services/password-reset";
import { ResetForm } from "./reset-form";

/** Public: the page a password reset link opens. */
export default async function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  const reset = await viewPasswordReset(token);
  const problem = !reset
    ? "This link is not valid. Check that you copied all of it."
    : reset.problem === "used"
      ? "This link has already been used."
      : reset.problem === "expired"
        ? "This link has expired."
        : null;

  return (
    <AuthShell title="Set a new password">
        {problem ? (
          <div className="space-y-4 text-[14px] text-ink">
            <p>{problem}</p>
            <Link href="/forgot-password" className="inline-block rounded-lg bg-[#c9a227] px-4 py-2 text-[13.5px] font-semibold text-[#17160f] transition-colors hover:bg-[#d5aa4b]">
              Ask for a new link
            </Link>
          </div>
        ) : (
          <>
            <p className="text-[13.5px] text-muted">
              For <strong className="text-ink">{reset!.email}</strong>.
            </p>
            <ResetForm token={token} />
          </>
        )}
    </AuthShell>
  );
}
