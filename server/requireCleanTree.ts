/* Run before a deploy. Every game logs the commit it was built from, and a build with
   uncommitted changes ("-dirty") cannot be traced back to the code that produced its data. */
import { execSync } from 'node:child_process';

const uncommitted = execSync('git status --porcelain').toString().trim();
if (uncommitted) {
  console.error('Commit before deploying. Uncommitted changes:\n' + uncommitted);
  process.exit(1);
}
