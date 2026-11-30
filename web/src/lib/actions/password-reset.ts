"use server";

import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { withTenant } from "@/lib/tenant";
import { ForbiddenError } from "@/lib/authz";
import { ValidationError } from "@/lib/services/classification";
import { adminResetLink, completePasswordReset, requestPasswordReset } from "@/lib/services/password-reset";
import type { InviteState } from "./invitations";
import { actor, str } from "./run";

export type ForgotState = { sent: boolean };

/** Public: /forgot-password. The answer is the same whether or not the account exists. */
export async function forgotPasswordAction(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const result = await requestPasswordReset(str(form, "email"));
  if (result && result.status !== "sent") console.error("Password reset email not sent:", result.detail);
  return { sent: true };
}

export type ResetState = { error?: string };

/** Public: /reset-password/<token>. */
export async function resetPasswordAction(token: string, _prev: ResetState, form: FormData): Promise<ResetState> {
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const confirm = typeof form.get("confirm") === "string" ? (form.get("confirm") as string) : "";
  try {
    await completePasswordReset(token, password, confirm);
  } catch (e) {
    if (e instanceof ValidationError) return { error: e.message };
    throw e;
  }
  redirect("/login?reset=done");
}

/** Team page: an admin makes a reset link for a member and passes it on. */
export async function adminResetLinkAction(_prev: InviteState, form: FormData): Promise<InviteState> {
  const ctx = await getCtx();
  try {
    const r = await withTenant(ctx, (tx) => adminResetLink(tx, { ...actor(ctx), role: ctx.role }, str(form, "membershipId")));
    return { ok: true, kind: "reset", name: r.name, email: r.email, link: r.link };
  } catch (e) {
    if (e instanceof ValidationError || e instanceof ForbiddenError) return { ok: false, error: e.message };
    throw e;
  }
}
