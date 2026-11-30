import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type Tx = Prisma.TransactionClient;

/**
 * Drops to the `hub_app` role for the transaction (migration `app_role`), so
 * row-level security applies even if the login role could bypass it.
 */
const SET_APP_ROLE = "SET LOCAL ROLE hub_app";

/**
 * Runs `fn` in a transaction scoped to one organisation. Row-level security
 * policies (migration `row_level_security`) only show rows whose
 * `organizationId` equals `orgId`, so a bug in a query cannot leak another
 * tenant's data. Every tenant-data read or write goes through here.
 */
export async function withTenant<T>(
  scope: { userId: string; orgId: string },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(SET_APP_ROLE);
    await tx.$executeRaw`SELECT set_config('app.user_id', ${scope.userId}, true), set_config('app.org_id', ${scope.orgId}, true)`;
    return fn(tx);
  });
}

/**
 * Runs `fn` knowing only who the user is — before an organisation is chosen.
 * Under RLS this sees the user's own memberships and the organisations they
 * belong to, and nothing else.
 */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(SET_APP_ROLE);
    await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
    return fn(tx);
  });
}

/**
 * Runs `fn` for an anonymous visitor: no user, no organisation. Under RLS
 * this sees no tenant rows at all; the only thing it can do is what a
 * policy allows without a tenant, i.e. insert a demo request.
 */
export async function withPublic<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(SET_APP_ROLE);
    return fn(tx);
  });
}

/**
 * Runs `fn` for someone holding an invitation link, before they have an
 * account. Under RLS the transaction sees only the invitation whose token
 * hash it carries (migration `invitations_pilot`). `enter` then scopes the
 * rest of the same transaction to the invitation's organisation, so the
 * account, the membership and the acceptance are written together or not
 * at all.
 */
export async function withInviteToken<T>(
  tokenHash: string,
  fn: (tx: Tx, enter: (scope: { userId: string; orgId: string }) => Promise<void>) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(SET_APP_ROLE);
    await tx.$executeRaw`SELECT set_config('app.invite_token', ${tokenHash}, true)`;
    const enter = async (scope: { userId: string; orgId: string }) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${scope.userId}, true), set_config('app.org_id', ${scope.orgId}, true)`;
    };
    return fn(tx, enter);
  });
}

/**
 * Runs `fn` for a password reset, with no tenant. Under RLS it sees only the
 * reset whose token hash it carries; `forUser` widens that to one user's
 * resets once the app has identified the user (migration `password_resets`).
 */
export async function withPasswordReset<T>(
  scope: { tokenHash?: string; userId?: string },
  fn: (tx: Tx, forUser: (userId: string) => Promise<void>) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(SET_APP_ROLE);
    await tx.$executeRaw`SELECT set_config('app.reset_token', ${scope.tokenHash ?? ""}, true), set_config('app.reset_user', ${scope.userId ?? ""}, true)`;
    const forUser = async (userId: string) => {
      await tx.$executeRaw`SELECT set_config('app.reset_user', ${userId}, true)`;
    };
    return fn(tx, forUser);
  });
}
