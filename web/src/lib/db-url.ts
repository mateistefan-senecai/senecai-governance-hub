/**
 * The app's tables live in their own PostgreSQL schema, so it can share a
 * database with other applications (the production database also holds the
 * retired prototype's tables in `public`) without any overlap.
 */
export const DB_SCHEMA = process.env.DB_SCHEMA || "hub";

/** Adds `schema=` to a connection string, for `prisma migrate`. */
export function withSchema(url: string | undefined): string | undefined {
  if (!url) return url;
  const u = new URL(url);
  u.searchParams.set("schema", DB_SCHEMA);
  return u.toString();
}

/**
 * The database the app uses. While the move from N. Virginia to Frankfurt is
 * under way both are connected to the Vercel project: the Frankfurt one under
 * the prefix `DATABASE_FOR_ACTUM_`, which wins as soon as it is there (see scripts/move-to-eu.ts).
 * Vercel previews never use it: a preview must not write to the new database.
 */
export function usesEuDatabase(): boolean {
  return Boolean(process.env.DATABASE_FOR_ACTUM_DATABASE_URL) && process.env.VERCEL_ENV !== "preview";
}

export function databaseUrl(): string | undefined {
  return usesEuDatabase() ? process.env.DATABASE_FOR_ACTUM_DATABASE_URL : process.env.DATABASE_URL;
}

/** The same database without the pooler, for migrations and bulk copies. */
export function directDatabaseUrl(): string | undefined {
  if (usesEuDatabase()) return process.env.DATABASE_FOR_ACTUM_DATABASE_URL_UNPOOLED || process.env.DATABASE_FOR_ACTUM_DATABASE_URL;
  return process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
}
