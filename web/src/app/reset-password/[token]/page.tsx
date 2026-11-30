import Link from "next/link";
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
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center px-4">
      <div className="mb-8 text-center">
        <p className="font-narrow text-[11px] font-semibold uppercase tracking-micro-wide text-gold-hover">SenecAI · EU AI Act</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Set a new password</h1>
      </div>
      <div className="w-full max-w-sm rounded-xl border border-hairline bg-surface p-6 shadow-sm">
        {problem ? (
          <div className="space-y-4 text-[14px] text-ink">
            <p>{problem}</p>
            <Link href="/forgot-password" className="inline-block rounded-lg bg-gold px-4 py-2 text-[13px] font-semibold text-white hover:bg-gold-hover">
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
      </div>
    </div>
  );
}
