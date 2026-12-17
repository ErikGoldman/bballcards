import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

/* Logged with every game, so analytics can be tied back to the code (and card values)
   that produced it. "-dirty" builds came from uncommitted changes and cannot be traced exactly. */
function buildId(): string {
  const git = (cmd: string) => execSync('git ' + cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  try {
    return git('rev-parse --short=12 HEAD') + (git('status --porcelain') ? '-dirty' : '');
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  define: { __BUILD__: JSON.stringify(buildId()) },
  /* three.js r128 alone is ~540 kB and is not tree-shakable */
  build: { chunkSizeWarningLimit: 700 },
  /* `npm run serve` must be running for analytics to land during `npm run dev` */
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
