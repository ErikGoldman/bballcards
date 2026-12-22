/* Sends tutorial runs to the analytics server. Best effort, like the game uploader, but with no queue:
   a run is small and goes up whole each time it gets further, and the server keeps the furthest version
   it has seen, so a later post makes up for a lost one and resending is always safe. */
import type { TutorialRun } from './tutorialLog.ts';

export class TutorialUploader {
  /* the latest version of each run the server has not confirmed */
  private readonly unconfirmed = new Map<string, TutorialRun>();
  private readonly url: string;

  constructor(url: string) {
    this.url = url;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.beaconUnconfirmed();
    });
  }

  push(run: TutorialRun): void {
    this.unconfirmed.set(run.runId, run);
    void this.post(run);
  }

  private async post(run: TutorialRun): Promise<void> {
    try {
      const res = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify(run) });
      if (res.ok && this.unconfirmed.get(run.runId) === run) this.unconfirmed.delete(run.runId);
    } catch {
      /* offline or no server: it goes again when the run gets further or the tab is hidden */
    }
  }

  /* The page may be closing: hand what is left to the browser. */
  private beaconUnconfirmed(): void {
    for (const run of this.unconfirmed.values())
      navigator.sendBeacon(this.url, new Blob([JSON.stringify(run)], { type: 'application/json' }));
  }
}
