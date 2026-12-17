/* Copies the deployed database into a local SQLite file, for the report and for ad hoc queries.
   node server/pull.ts [--local]   (--local copies `npm run serve`'s database instead) */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PULLED_DB } from './sqliteFile.ts';

const from = process.argv.includes('--local') ? '--local' : '--remote';
const dump = PULLED_DB + '.sql';
mkdirSync(dirname(PULLED_DB), { recursive: true });
execFileSync('npx', ['wrangler', 'd1', 'export', 'iso-night', from, '--output', dump], { stdio: 'inherit' });
rmSync(PULLED_DB, { force: true });
const db = new DatabaseSync(PULLED_DB);
db.exec(readFileSync(dump, 'utf8'));
db.close();
rmSync(dump);
console.log('Wrote ' + PULLED_DB);
