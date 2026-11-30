// Password resets. Two ways to get a link, both valid once and for an hour:
//   - the person asks on /forgot-password and gets it by email (needs an
//     email provider; the answer never says whether the account exists);
//   - an org admin makes one on the Team page and passes it on, for someone
//     whose account belongs to that organisation only. A person who also
//     works in another organisation (e.g. a lawyer reviewing for a client)
//     cannot be reset by one organisation's admin: that admin would gain
//     access to the other organisation's data.

import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Tx } from "@/lib/tenant";
import { withPasswordReset } from "@/lib/tenant";
import { appUrl, sendEmail, type EmailResult } from "@/lib/email";
import { ForbiddenError } from "@/lib/authz";
import { audit, type Actor } from "./audit";
import { ValidationError } from "./classification";
import { MIN_PASSWORD_LENGTH } from "./invitations";

export const RESET_MINUTES = 60;
/** At most this many self-service requests per account per hour. */
const MAX_REQUESTS_PER_HOUR = 3;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
export const resetLink = (token: string) => `${appUrl()}/reset-password/${token}`;

async function issue(tx: Tx, userId: string, requestedBy: "self" | "admin", now: Date) {
  const token = randomBytes(32).toString("base64url");
  await tx.passwordReset.create({
    data: { userId, tokenHash: hash(token), requestedBy, expiresAt: new Date(now.getTime() + RESET_MINUTES * 60_000) },
  });
  return token;
}

/**
 * Self-service request. Always resolves the same way, whether or not the
 * account exists, so the page reveals nothing; returns the email result for
 * logging only.
 */
export async function requestPasswordReset(email: string, now = new Date()): Promise<EmailResult | null> {
  const address = email.trim().toLowerCase();
  if (!address) return null;
  return withPasswordReset({}, async (tx, forUser) => {
    const user = await tx.user.findUnique({ where: { email: address } });
    if (!user) return null;
    await forUser(user.id);
    const recent = await tx.passwordReset.count({ where: { userId: user.id, createdAt: { gt: new Date(now.getTime() - 3_600_000) } } });
    if (recent >= MAX_REQUESTS_PER_HOUR) return null;
    const token = await issue(tx, user.id, "self", now);
    return sendEmail({
      to: [user.email],
      subject: "Set a new password for the Governance Hub",
      text: [
        `Hello ${user.name},`,
        "",
        `Someone asked to reset the password of your SenecAI Governance Hub account. Set a new one here (the link is valid for ${RESET_MINUTES} minutes and works once):`,
        resetLink(token),
        "",
        "If it was not you, ignore this email: your password stays as it is.",
      ].join("\n"),
    });
  });
}

/**
 * An org admin makes a reset link for a member of their organisation and
 * passes it on. Refused for an account that also belongs to another
 * organisation, and for the admin's own account.
 */
export async function adminResetLink(tx: Tx, admin: Actor & { role: string }, membershipId: string, now = new Date()) {
  if (admin.role !== "ORG_ADMIN") throw new ForbiddenError("Only an organisation admin can make a password reset link.");
  const member = await tx.membership.findFirst({ where: { id: membershipId, organizationId: admin.orgId }, include: { user: true } });
  if (!member) throw new ValidationError("That person is not a member of this organisation.");
  if (member.userId === admin.userId) throw new ValidationError("Use “Forgot your password?” on the sign-in page for your own account.");

  // Count the person's memberships elsewhere. The membership policy shows a
  // user's own memberships, so look as that user for this one query.
  await tx.$executeRaw`SELECT set_config('app.user_id', ${member.userId}, true)`;
  const elsewhere = await tx.membership.count({ where: { userId: member.userId, organizationId: { not: admin.orgId } } });
  await tx.$executeRaw`SELECT set_config('app.user_id', ${admin.userId}, true)`;
  if (elsewhere) {
    throw new ForbiddenError(
      `${member.user.name} also works in another organisation, so only they can reset their password (“Forgot your password?” on the sign-in page).`,
    );
  }

  await tx.$executeRaw`SELECT set_config('app.reset_user', ${member.userId}, true)`;
  const token = await issue(tx, member.userId, "admin", now);
  await audit(tx, admin, { entityType: "User", entityId: member.userId, action: "password_reset.link_created", after: { membershipId } });
  return { name: member.user.name, email: member.user.email, link: resetLink(token) };
}

export type ResetView = { email: string; problem: null | "expired" | "used" };

export async function viewPasswordReset(token: string, now = new Date()): Promise<ResetView | null> {
  return withPasswordReset({ tokenHash: hash(token) }, async (tx) => {
    const r = await tx.passwordReset.findUnique({ where: { tokenHash: hash(token) }, include: { user: { select: { email: true } } } });
    if (!r) return null;
    return { email: r.user.email, problem: r.usedAt ? "used" : r.expiresAt < now ? "expired" : null };
  });
}

/** Sets the new password and cancels every other open link of the account. Returns the email to sign in with. */
export async function completePasswordReset(token: string, password: string, confirm: string, now = new Date()) {
  if (password.length < MIN_PASSWORD_LENGTH) throw new ValidationError(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (password !== confirm) throw new ValidationError("The two passwords do not match.");
  return withPasswordReset({ tokenHash: hash(token) }, async (tx, forUser) => {
    const r = await tx.passwordReset.findUnique({ where: { tokenHash: hash(token) } });
    if (!r || r.usedAt) throw new ValidationError("This link has already been used. Ask for a new one.");
    if (r.expiresAt < now) throw new ValidationError("This link has expired. Ask for a new one.");
    await forUser(r.userId);
    const user = await tx.user.update({ where: { id: r.userId }, data: { passwordHash: await bcrypt.hash(password, 10) } });
    await tx.passwordReset.updateMany({ where: { userId: r.userId, usedAt: null }, data: { usedAt: now } });
    return { email: user.email };
  });
}
