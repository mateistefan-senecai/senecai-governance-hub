"use client";

import { useActionState } from "react";
import { resetPasswordAction, type ResetState } from "@/lib/actions/password-reset";

const LABEL = "block font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label";
const INPUT = "mt-1.5 block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[14px] text-ink";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPasswordAction.bind(null, token), {});
  return (
    <form action={action} className="mt-4 space-y-4">
      <div>
        <label htmlFor="password" className={LABEL}>New password</label>
        <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className={INPUT} />
        <p className="mt-1 text-[12px] text-muted">At least 10 characters.</p>
      </div>
      <div>
        <label htmlFor="confirm" className={LABEL}>Repeat the password</label>
        <input id="confirm" name="confirm" type="password" required minLength={10} autoComplete="new-password" className={INPUT} />
      </div>
      {state.error && (
        <p role="alert" className="text-[13px] text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="w-full rounded-lg bg-[#c9a227] px-4 py-2.5 text-[14px] font-semibold text-[#17160f] shadow-[0_8px_20px_-10px_rgba(138,106,31,0.7)] transition-colors hover:bg-[#d5aa4b] disabled:opacity-50"
      >
        {pending ? "Saving…" : "Save the new password"}
      </button>
    </form>
  );
}
