/* Prints play stats for one build (default: the newest). node server/report.ts [build] */
import { resolve } from 'node:path';
import { openDb } from './db.ts';
import { builds, stats } from './queries.ts';

const db = openDb(process.env.DB_PATH ?? resolve(import.meta.dirname, '../data/iso-night.db'));
const all = builds(db);
console.log('Builds (newest first):');
console.table(all);
const build = process.argv[2] ?? all[0]?.build;
if (!build) { console.log('No games logged yet.'); process.exit(0) }
const s = stats(db, String(build));
console.log(`\nBuild ${build}`);
console.table([s.games]);
console.log('Possession outcomes:');
console.table(s.possessions);
console.log('Cards (playable_seen counts each playable copy in hand at each decision):');
console.table(s.cards);
