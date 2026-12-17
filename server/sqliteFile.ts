/* A SQLite database behind the server's Sql interface, for the tests and the report. */
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Row, Sql } from './sql.ts';

const MIGRATIONS = resolve(import.meta.dirname, '../migrations');
/* where `npm run pull` puts its copy of the deployed database */
export const PULLED_DB = resolve(import.meta.dirname, '../data/iso-night-live.db');

export type SqliteFile = Sql & { close(): void };

function sqlOver(db: DatabaseSync): SqliteFile {
  return {
    async rows(sql, ...params) { return db.prepare(sql).all(...params) as Row[] },
    async runTogether(statements) {
      db.exec('BEGIN');
      try {
        for (const s of statements) db.prepare(s.sql).run(...s.params);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => db.close(),
  };
}

export const openSqliteFile = (path: string): SqliteFile => sqlOver(new DatabaseSync(path, { readOnly: true }));

/* In memory, with the deployed schema: the same migration files D1 is given. */
export function openEmptyDatabase(): SqliteFile {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS).sort()) db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  return sqlOver(db);
}
