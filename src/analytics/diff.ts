import type { Changes } from './log.ts';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/* Recurses into objects; arrays and scalars are compared whole, so a hand
   change reads as one before/after pair instead of per-index noise. */
export function diff(before: unknown, after: unknown, path = '', out: Changes = {}): Changes {
  if (isRecord(before) && isRecord(after)) {
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)]))
      diff(before[k], after[k], path ? path + '.' + k : k, out);
  } else if (JSON.stringify(before) !== JSON.stringify(after)) {
    out[path] = [before, after];
  }
  return out;
}
