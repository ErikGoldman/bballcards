/* crypto.randomUUID only exists in secure contexts; getRandomValues works on plain http too. */
export function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}
