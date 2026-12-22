/* Prints play stats for one build (default: the newest) from a SQLite file: node server/report.ts [build]
   DB_PATH picks the file; by default it is the copy of the deployed database that `npm run pull` makes. */
import { openSqliteFile, PULLED_DB } from './sqliteFile.ts';
import { builds, stats } from './queries.ts';

const sql = openSqliteFile(process.env.DB_PATH || PULLED_DB);
const all = await builds(sql);
console.log('Builds (newest first):');
console.table(all);
const build = process.argv[2] ?? all[0]?.build;
if (!build) { console.log('No games logged yet.'); process.exit(0) }
const s = await stats(sql, String(build));
console.log(`\nBuild ${build}`);
console.table([s.games]);
console.log('Possession outcomes:');
console.table(s.possessions);
console.log('Cards (playable_seen counts each playable copy in hand at each decision):');
console.table(s.cards);
console.log('Tutorial runs (left_open: the player left in the middle):');
console.table(s.tutorial.runs);
console.log('Tutorial steps (how many runs were shown each, and where runs stopped):');
console.table(s.tutorial.steps);
