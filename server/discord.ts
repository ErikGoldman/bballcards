/* Milestones as messages in a Discord channel, through a channel webhook. */
import type { Milestone } from './milestones.ts';

/* Client ids and builds come from whoever posted the log, so they are shown as inert code. */
const code = (s: string, length: number) => '`' + s.replace(/`/g, '').slice(0, length) + '`';
const player = (clientId: string) => 'player ' + code(clientId, 8);
const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

export function describeMilestone(m: Milestone): string {
  if (m.kind === 'started') return `🏀 ${player(m.clientId)} started their ${ordinal(m.gamesByClient)} game (build ${code(m.build, 20)})`;
  return m.won ? `🏆 ${player(m.clientId)} won with ${m.score}` : `💀 ${player(m.clientId)} lost with ${m.score}`;
}

/* Never rejects: a ping that fails is logged and dropped, since the upload it reports has already been saved. */
export async function postToDiscord(webhookUrl: string, content: string): Promise<void> {
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      /* no mentions: a webhook may ping @everyone, and part of the text is the uploader's */
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });
    if (!res.ok) console.error('Discord refused a ping: ' + res.status);
  } catch (err) {
    console.error('Discord ping failed', err);
  }
}
