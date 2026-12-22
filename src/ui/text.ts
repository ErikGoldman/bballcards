/* Wording helpers with no DOM, so node code can use them too. */
export const signed = (n: number) => (n > 0 ? '+' : '') + n;
export const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
