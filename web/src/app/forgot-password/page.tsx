"use client";

import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { useActionState } from "react";
import { forgotPasswordAction, type ForgotState } from "@/lib/actions/password-reset";

/** Public: ask for a link to set a new password. */
export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { sent: false });
  return (
    <AuthShell title="Forgot your password?" footer={<Link href="/login" className="font-semibold text-[#8a6a1f] underline-offset-2 hover:underline">← Back to sign in</Link>}>
        {state.sent ? (
          <div role="status" className="space-y-3 text-[14px] text-ink">
            <p>If an account exists for that email, we have sent it a link to set a new password. The link is valid for 60 minutes.</p>
            <p className="text-[13px] text-muted">
              Nothing arrived? Check your spam folder, or ask your organisation&rsquo;s admin or your SenecAI consultant for a reset link.
            </p>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <p className="text-[13.5px] text-muted">Enter your account&rsquo;s email and we&rsquo;ll send you a link to set a new password.</p>
            <div>
              <label htmlFor="email" className="block font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="mt-1.5 block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[14px] text-ink"
              />
            </div>
            <button
              disabled={pending}
              className="w-full rounded-lg bg-[#c9a227] px-4 py-2.5 text-[14px] font-semibold text-[#17160f] shadow-[0_8px_20px_-10px_rgba(138,106,31,0.7)] transition-colors hover:bg-[#d5aa4b] disabled:opacity-50"
            >
              {pending ? "Sending…" : "Send me a link"}
            </button>
          </form>
        )}
    </AuthShell>
  );
}
