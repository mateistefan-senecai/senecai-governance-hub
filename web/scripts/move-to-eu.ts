// Moves the data from the old database (N. Virginia, DATABASE_URL*) to the new
// one (Frankfurt, DATABASE_FOR_ACTUM_DATABASE_URL*). Runs in every build, after `next build`,
// so that little time passes between the copy and the new version going live.
// Without DATABASE_FOR_ACTUM_DATABASE_URL, and in Vercel previews, it does nothing.
//
// The old database is only read. The new one is filled in one transaction,
// which is committed only if every table matches the old one row for row; any
// problem fails the build, and the version already live stays on the old
// database. If a build fails after the copy, the next one copies again, unless
// the new database has been written to since: then it is the live one, and is
// left alone.
//
// Remove this script, and the DATABASE_FOR_ACTUM_ prefix, once the old database is deleted.

import "dotenv/config";
import { pipeline } from "node:stream/promises";
import { Client } from "pg";
import { from as copyFrom, to as copyTo } from "pg-copy-streams";
import { DB_SCHEMA, directDatabaseUrl, usesEuDatabase } from "../src/lib/db-url";

const MAX_BYTES = 800 * 1024 * 1024; // the free plan holds 1 GB
const q = (name: string) => `"${name.replaceAll('"', '""')}"`;
const table = (name: string) => `${q(DB_SCHEMA)}.${q(name)}`;

type Fingerprint = Record<string, string>;

async function main() {
  if (!usesEuDatabase()) {
    console.log("move-to-eu: no DATABASE_FOR_ACTUM_DATABASE_URL, or a preview; nothing to move.");
    return;
  }
  const newUrl = directDatabaseUrl()!;
  const oldUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  const newHost = new URL(newUrl).hostname;
  if (!/\.eu-central-1\./.test(newHost) && newHost !== "localhost") {
    throw new Error("DATABASE_FOR_ACTUM_DATABASE_URL is not in Frankfurt (eu-central-1).");
  }

  const target = await connect(newUrl);
  try {
    if (!oldUrl) {
      if (!(await previousMove(target))) throw new Error("The old database is not connected and its data was never copied.");
      console.log("move-to-eu: already moved; the old database is no longer connected.");
      return;
    }
    if (oldUrl === newUrl) throw new Error("DATABASE_URL and DATABASE_FOR_ACTUM_DATABASE_URL are the same database.");
    const source = await connect(oldUrl);
    try {
      await move(source, target);
    } finally {
      await source.end();
    }
  } finally {
    await target.end();
  }
}

async function move(source: Client, target: Client) {
  // One consistent, read-only view of the old database.
  await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const tables = await listTables(source);
  if (!tables.length) throw new Error("The old database has no tables to copy.");
  const [before, after] = [await shape(source), await shape(target)];
  if (before !== after) throw new Error("The two databases do not have the same tables and migrations.");

  const { rows: [{ bytes }] } = await source.query(
    "SELECT sum(pg_total_relation_size(c.oid))::bigint AS bytes FROM pg_class c WHERE relnamespace = $1::regnamespace AND relkind = 'r'",
    [DB_SCHEMA],
  );
  console.log(`move-to-eu: ${tables.length} tables, ${(Number(bytes) / 1024 / 1024).toFixed(1)} MB.`);
  if (Number(bytes) > MAX_BYTES) throw new Error("Too much data for the new database's plan.");

  const old = await fingerprint(source, tables);

  await target.query("BEGIN");
  await target.query("CREATE SCHEMA IF NOT EXISTS move_to_eu");
  await target.query("CREATE TABLE IF NOT EXISTS move_to_eu.run (at timestamptz NOT NULL DEFAULT now(), fingerprint jsonb NOT NULL)");
  // Two builds at once: the second waits here, then sees what the first did.
  await target.query("LOCK TABLE move_to_eu.run IN ACCESS EXCLUSIVE MODE");
  await target.query(`LOCK TABLE ${tables.map(table).join(", ")} IN ACCESS EXCLUSIVE MODE`);

  const previous = await previousMove(target);
  const current = await fingerprint(target, tables);
  if (previous) {
    if (!same(previous, current)) {
      console.log("move-to-eu: already moved, and the new database is in use; left alone.");
      await target.query("ROLLBACK");
      return;
    }
    if (same(previous, old)) {
      console.log("move-to-eu: already moved; nothing has changed since.");
      await target.query("ROLLBACK");
      return;
    }
    console.log("move-to-eu: the old database has changed since the last copy; copying again.");
  } else if (Object.values(current).some((f) => !f.startsWith("0:"))) {
    throw new Error("The new database already holds data that this script did not copy.");
  }

  // The guards (append-only audit log, released documents) are for the app, not
  // for a copy. Rolled back with everything else if anything fails.
  for (const t of tables) await target.query(`ALTER TABLE ${table(t)} DISABLE TRIGGER USER`);
  await target.query(`TRUNCATE ${tables.map(table).join(", ")}`);
  for (const t of tables) {
    const columns = (await columnsOf(source, t)).map(q).join(", ");
    await pipeline(
      source.query(copyTo(`COPY ${table(t)} (${columns}) TO STDOUT`)),
      target.query(copyFrom(`COPY ${table(t)} (${columns}) FROM STDIN`)),
    );
  }
  for (const t of tables) await target.query(`ALTER TABLE ${table(t)} ENABLE TRIGGER USER`);

  const copied = await fingerprint(target, tables);
  const different = tables.filter((t) => copied[t] !== old[t]);
  if (different.length) throw new Error(`The copy differs from the original in: ${different.join(", ")}.`);

  await target.query("DELETE FROM move_to_eu.run");
  await target.query("INSERT INTO move_to_eu.run (fingerprint) VALUES ($1)", [JSON.stringify(copied)]);
  await target.query("COMMIT");
  // Row counts only: build logs must not carry client data.
  for (const t of tables) console.log(`  ${t}: ${copied[t].split(":")[0]} rows, identical`);
  console.log("move-to-eu: all data copied to Frankfurt and checked.");
}

async function connect(connectionString: string): Promise<Client> {
  const client = new Client({ connectionString });
  await client.connect();
  // The same text form on both sides, and an error instead of missing rows
  // should row-level security apply to this role.
  await client.query("SET TimeZone = 'UTC'; SET DateStyle = 'ISO, YMD'; SET bytea_output = 'hex'; SET extra_float_digits = 1; SET row_security = off");
  return client;
}

/** The app's tables, each after the tables it refers to. */
async function listTables(client: Client): Promise<string[]> {
  const { rows } = await client.query<{ name: string; parents: string[] }>(
    `SELECT c.relname AS name,
            ARRAY(SELECT p.relname::text FROM pg_constraint f JOIN pg_class p ON p.oid = f.confrelid
                  WHERE f.conrelid = c.oid AND f.contype = 'f' AND f.confrelid <> c.oid) AS parents
     FROM pg_class c
     WHERE c.relnamespace = $1::regnamespace AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
     ORDER BY 1`,
    [DB_SCHEMA],
  );
  const ordered: string[] = [];
  let left = rows;
  while (left.length) {
    const ready = left.filter((r) => r.parents.every((p) => ordered.includes(p)));
    if (!ready.length) throw new Error("The tables refer to each other in a circle.");
    ordered.push(...ready.map((r) => r.name));
    left = left.filter((r) => !ready.includes(r));
  }
  return ordered;
}

async function columnsOf(client: Client, name: string): Promise<string[]> {
  const { rows } = await client.query(
    "SELECT attname FROM pg_attribute WHERE attrelid = $1::regclass AND attnum > 0 AND NOT attisdropped ORDER BY attnum",
    [table(name)],
  );
  return rows.map((r) => r.attname);
}

/** Tables, columns, types and applied migrations, to compare the two databases. */
async function shape(client: Client): Promise<string> {
  const columns = await client.query(
    `SELECT c.relname, a.attname, format_type(a.atttypid, a.atttypmod) AS type
     FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
     WHERE c.relnamespace = $1::regnamespace AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
     ORDER BY 1, a.attnum`,
    [DB_SCHEMA],
  );
  const migrations = await client.query(
    `SELECT migration_name FROM ${table("_prisma_migrations")} WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY 1`,
  );
  return JSON.stringify([columns.rows, migrations.rows]);
}

/** "<rows>:<hash of every row>" per table. */
async function fingerprint(client: Client, tables: string[]): Promise<Fingerprint> {
  const result: Fingerprint = {};
  for (const t of tables) {
    const { rows } = await client.query(
      `SELECT count(*) || ':' || coalesce(md5(string_agg(h, '' ORDER BY h COLLATE "C")), '') AS f FROM (SELECT md5(t::text) AS h FROM ${table(t)} t) r`,
    );
    result[t] = rows[0].f;
  }
  return result;
}

async function previousMove(client: Client): Promise<Fingerprint | null> {
  const { rows: [{ exists }] } = await client.query("SELECT to_regclass('move_to_eu.run') IS NOT NULL AS exists");
  if (!exists) return null;
  const { rows } = await client.query("SELECT fingerprint FROM move_to_eu.run");
  return rows[0]?.fingerprint ?? null;
}

const same = (a: Fingerprint, b: Fingerprint) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((t) => a[t] === b[t]);

main().catch((e) => {
  console.error(`move-to-eu: ${e instanceof Error ? e.message : e}`);
  console.error("move-to-eu: nothing was changed; the version already live keeps using the old database.");
  process.exit(1);
});
