import type { TokenIcon, Zone } from '../engine/rules.ts';

const sv = (d: string) => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';

export const IC = {
  mom:sv('<path d="M13 2L5 13h6l-1 9 8-12h-6z" fill="currentColor" stroke="none"/>'),
  play:sv('<path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/>'),
  in:sv('<ellipse cx="12" cy="4.5" rx="5" ry="2"/><path d="M12 21V11M8 15l4-4 4 4"/>'),
  out:sv('<ellipse cx="12" cy="4.5" rx="5" ry="2"/><path d="M12 10v11M8 17l4 4 4-4"/>'),
  draw:sv('<rect x="3.5" y="7" width="10" height="14" rx="2"/><path d="M8 3.5h9.5a2 2 0 012 2V17M6 14h5M8.5 11.5v5"/>'),
  sep:sv('<path d="M4 5v14M20 5v14M8 12h8M10 9.5L7.5 12l2.5 2.5M14 9.5l2.5 2.5-2.5 2.5"/>'),
  ball:sv('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c3 3.4 3 8.6 0 12M18 6c-3 3.4-3 8.6 0 12"/>'),
  eye:sv('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  offBalanceLeft:sv('<circle cx="7" cy="6" r="2.5"/><path d="M8.5 8.5L14 19M9 21h10"/>'),
  offBalance:sv('<circle cx="17" cy="6" r="2.5"/><path d="M15.5 8.5L10 19M5 21h10"/>'),
  guard: sv('<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>'),
  press: sv('<path d="M3 14h9l3-3h5l-2 3 2 3h-5l-3-3"/><path d="M4 9l2 1.5M5 19l2-1.5"/>'),
} satisfies Record<TokenIcon, string> & Record<string, string>;

export function zoneIcon(zs: Zone[]): string {
  const on = (z: Zone) => zs.indexOf(z) >= 0 ? 'fill="currentColor"' : 'opacity=".4"';
  return sv('<circle cx="12" cy="3.5" r="2"/><rect x="8" y="7.5" width="8" height="3.5" rx="1" '+on('Paint')+'/><rect x="5" y="13" width="14" height="3.5" rx="1" '+on('Mid')+'/><rect x="2" y="18.5" width="20" height="3.5" rx="1" '+on('Arc')+'/>');
}
