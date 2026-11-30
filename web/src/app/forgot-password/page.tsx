"use client";

import Link from "next/link";
import { useActionState } from "react";
import { forgotPasswordAction, type ForgotState } from "@/lib/actions/password-reset";

/** Public: ask for a link to set a new password. */
export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { sent: false });
  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center px-4">
      <div className="mb-8 text-center">
        <p className="font-narrow text-[11px] font-semibold uppercase tracking-micro-wide text-gold-hover">SenecAI · EU AI Act</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-ink">Forgot your password?</h1>
      </div>
      <div className="w-full max-w-sm rounded-xl border border-hairline bg-surface p-6 shadow-sm">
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
              className="w-full rounded-lg bg-gold px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:bg-gold-hover disabled:opacity-50"
            >
              {pending ? "Sending…" : "Send me a link"}
            </button>
          </form>
        )}
      </div>
      <Link href="/login" className="mt-5 text-[13px] text-muted underline-offset-2 hover:underline">
        ← Back to sign in
      </Link>
    </div>
  );
}
