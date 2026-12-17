/* Rules data: tuning, the defender's looks, cards and the starter deck. Pure data, no logic. */

export type Zone = 'Arc' | 'Mid' | 'Paint';
export type Side = 'Left' | 'Right';
export type ZoneTable = Record<Zone, number>;

export interface Tuning {
  beats: number;
  energy: number;
  draw: number;
  pts: ZoneTable;
  base: ZoneTable;
  per: number;
  lean: ZoneTable;
  close: number;
  set: number;
  cap: ZoneTable;
  /* share of a missed shot's percentage that is banked as Due */
  dueShare: number;
  target: number;
  poss: number;
}

/* Mutable on purpose: sim.ts overrides target and poss from the command line. */
export const T: Tuning = {
  beats: 3, energy: 3, draw: 5,
  pts: { Arc: 3, Mid: 2, Paint: 2 },
  base: { Arc: 5, Mid: 35, Paint: 55 },
  per: 5,
  lean: { Arc: 15, Mid: 30, Paint: 15 },
  close: 15, set: 10,
  cap: { Arc: 50, Mid: 80, Paint: 90 },
  dueShare: 0.2,
  target: 6, poss: 4,
};

/* Inner to outer: moving "in" goes toward index 0. */
export const ZORDER: readonly Zone[] = ['Paint', 'Mid', 'Arc'];

export const DEF = { name: 'The Gambler', tag: 'Swipes at the ball and closes out hard.' } as const;

export type LookId = 'reach' | 'body' | 'wall' | 'close' | 'sag' | 'trap';

export interface LookDef {
  id: LookId;
  name: string;
  /* base Pressure; 0 means the look never brings Pressure */
  press: number;
  rule: string;
  /* weight when rolling a look */
  w: number;
}

export const LOOKS: readonly LookDef[] = [
  { id: 'reach', name: 'Reach In', press: 5, rule: 'Crossover, In-and-Out and Hesitation cost 1 more.', w: 3 },
  { id: 'body', name: 'Body Up', press: 4, rule: 'Drive costs 2 more Space, even off a lean.', w: 2 },
  { id: 'wall', name: 'Wall Up', press: 2, rule: 'You cannot Drive this beat.', w: 2 },
  { id: 'close', name: 'Close Out', press: 6, rule: 'A shot this beat is 15% worse, except in the Paint.', w: 2 },
  { id: 'sag', name: 'Sag Off', press: 0, rule: 'The first 3 Space you make this beat is lost.', w: 2 },
  { id: 'trap', name: 'Trap', press: 4, rule: 'You draw 1 fewer card this beat.', w: 2 },
];

export type TokenIcon = 'sep' | 'leanRight' | 'draw' | 'in' | 'out' | 'press' | 'mom';
/* [icon, label, style] shown on the card face */
export type Token = readonly [TokenIcon, string, string?];

export interface CardDef {
  name: string;
  cost: number;
  /* costs 1 more against Reach In */
  dribble?: boolean;
  /* makes him lean */
  lean?: boolean;
  /* cards drawn when played */
  draw?: number;
  /* triggers the freeze animation */
  freeze?: boolean;
  /* Space spent unless he is leaning */
  spend?: number;
  move?: 'in' | 'out';
  /* requires and consumes his lean */
  use?: boolean;
  /* playable only when his Pressure exceeds your Space */
  needsHeat?: boolean;
  text: string;
  tok: readonly Token[];
}

export type CardId =
  | 'crossover' | 'inout' | 'hesi' | 'drive' | 'snatch' | 'spin'
  | 'stepback' | 'backout' | 'protect' | 'pump' | 'sizeup';

export const CARDS: Record<CardId, CardDef> = {
  crossover: { name: 'Crossover', cost: 1, dribble: true, lean: true, text: '+3 Space, or +5 as your first card this beat. He leans.', tok: [['sep', '+3'], ['sep', '+5 first', 'ctr'], ['leanRight', 'Lean', 'ln']] },
  inout: { name: 'In-and-Out', cost: 1, dribble: true, lean: true, draw: 1, text: 'He leans. Draw 1.', tok: [['leanRight', 'Lean', 'ln'], ['draw', '+1']] },
  hesi: { name: 'Hesitation', cost: 1, freeze: true, dribble: true, text: 'Double the Space you made this beat.', tok: [['sep', 'x2 beat']] },
  drive: { name: 'Drive', cost: 0, spend: 3, move: 'in', text: 'Spend 3 Space to move in a zone. If he is leaning, use the lean instead.', tok: [['sep', '-3', 'neg'], ['leanRight', 'or use', 'use'], ['in', '', 'hl']] },
  snatch: { name: 'Snatch Back', cost: 1, use: true, text: 'Use his lean: +7 Space.', tok: [['leanRight', 'use', 'use'], ['sep', '+7']] },
  spin: { name: 'Spin Move', cost: 2, text: 'Use his lean: clear all his Pressure. Not leaning: -2 Pressure.', tok: [['leanRight', 'use', 'use'], ['press', 'clear', 'gd'], ['press', '-2 if not', 'ctr']] },
  stepback: { name: 'Stepback', cost: 1, move: 'out', text: '+5 Space. Move out a zone. Inside the Arc only.', tok: [['sep', '+5'], ['out', '', 'hl']] },
  backout: { name: 'Back It Out', cost: 1, move: 'out', text: '-6 Pressure. Move out a zone. Inside the Arc only.', tok: [['press', '-6', 'gd'], ['out', '', 'hl']] },
  protect: { name: 'Protect the Ball', cost: 1, text: '-5 Pressure.', tok: [['press', '-5', 'gd']] },
  pump: { name: 'Pump Fake', cost: 0, lean: true, needsHeat: true, text: 'Only when his Pressure is higher than your Space: he leans.', tok: [['press', '> Space', 'ctr'], ['leanRight', 'Lean', 'ln']] },
  sizeup: { name: 'Size Up', cost: 1, draw: 2, text: 'Draw 2. Free as your first card this beat.', tok: [['draw', '+2'], ['mom', '0 first', 'ctr']] },
};

export const DECK: readonly CardId[] = ['crossover', 'crossover', 'inout', 'hesi', 'drive', 'drive', 'snatch', 'spin', 'stepback', 'stepback', 'backout', 'protect', 'protect', 'pump', 'sizeup'];
