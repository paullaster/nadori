import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';

const MIGRATIONS_DIR = resolve(process.cwd(), 'drizzle');
const ADVISORY_LOCK_KEY = 48291047;

function getMigrationCredentials() {
  const host = process.env['SQL_HOST'];
  const database = process.env['SQL_DB_NAME'];
  const user = process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'];
  const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];
  const port = Number(process.env['SQL_PORT'] || 5432);

  if (!host || !database || !user || !password) {
    throw new Error(
      'SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER (or SQL_USER), and SQL_ADMIN_PASSWORD (or SQL_PASSWORD) must be set.',
    );
  }

  return { host, database, user, password, port };
}

function checksum(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

async function main() {
  const pool = new Pool({
    ...getMigrationCredentials(),
    max: 1,
    connectionTimeoutMillis: 15000,
  });

  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_KEY]);
    lockAcquired = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS "schema_migrations" (
        "filename" text PRIMARY KEY NOT NULL,
        "checksum" text NOT NULL,
        "applied_at" timestamptz DEFAULT now() NOT NULL
      );
    `);

    const appliedResult = await client.query<{ filename: string; checksum: string }>(
      'SELECT filename, checksum FROM "schema_migrations" ORDER BY filename ASC',
    );
    const applied = new Map(appliedResult.rows.map((row) => [row.filename, row.checksum]));

    const files = readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    if (files.length === 0) {
      console.log('No SQL migration files found in drizzle/.');
      return;
    }

    let executed = 0;
    for (const file of files) {
      const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
      const digest = checksum(sql);
      const previousDigest = applied.get(file);

      if (previousDigest) {
        if (previousDigest !== digest) {
          throw new Error(
            `Migration checksum mismatch for ${file}. Applied migrations must be immutable; create a new numbered migration instead.`,
          );
        }
        console.log(`Skipping already applied migration: ${file}`);
        continue;
      }

      console.log(`Applying migration: ${file}`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO "schema_migrations" ("filename", "checksum") VALUES ($1, $2)',
          [file, digest],
        );
        await client.query('COMMIT');
        executed += 1;
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed and was rolled back: ${(err as Error).message}`);
      }
    }

    console.log(
      executed === 0
        ? 'Database schema is already up to date.'
        : `Successfully applied ${executed} migration(s).`,
    );
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_KEY]).catch(() => {});
    }
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Migration runner failed:', error);
  process.exit(1);
});
