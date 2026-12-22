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
  /* points added to the shot while he is off-balance */
  offBalance: number;
  close: number;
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
  offBalance: 15,
  close: 15,
  cap: { Arc: 55, Mid: 80, Paint: 90 },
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
  { id: 'body', name: 'Body Up', press: 4, rule: 'Drive costs 2 more Space, even if he is off-balance.', w: 2 },
  { id: 'wall', name: 'Wall Up', press: 2, rule: 'You cannot Drive this phase.', w: 2 },
  { id: 'close', name: 'Close Out', press: 6, rule: 'A shot this phase is 15% worse, except in the Paint.', w: 2 },
  { id: 'sag', name: 'Sag Off', press: 0, rule: 'The first 3 Space you make this phase is lost.', w: 2 },
  { id: 'trap', name: 'Trap', press: 4, rule: 'You draw 1 fewer card this phase.', w: 2 },
];

export type TokenIcon = 'sep' | 'offBalance' | 'draw' | 'in' | 'out' | 'press' | 'mom' | 'ball';
/* A chip on the card face: [icon, label]. The icon says which resource it is about, and so its colour.
   'gain' marks the chip that stands for the card's Space gain, so the face can show Sag Off cutting it.
   'usedUp' marks something the card removes, which is printed crossed out. */
export type Token = readonly [TokenIcon, string, ('gain' | 'usedUp')?];
/* One row of chips, read left to right. 'then' is drawn as an arrow, 'or' as the word. */
export type TokenLine = readonly (Token | 'then' | 'or')[];

export interface CardDef {
  name: string;
  cost: number;
  /* costs 1 more against Reach In */
  dribble?: boolean;
  /* knocks him off-balance */
  offBalance?: boolean;
  /* cards drawn when played */
  draw?: number;
  /* doubles the Space made this beat */
  doubles?: boolean;
  /* removes Pressure, when there is any */
  clears?: boolean;
  /* triggers the freeze animation */
  freeze?: boolean;
  /* Space spent unless he is off-balance */
  spend?: number;
  move?: 'in' | 'out';
  /* playable only when he is off-balance, and removes it */
  use?: boolean;
  /* playable only when his Pressure exceeds your Space */
  needsHeat?: boolean;
  /* points added to the ceiling of the zone you are in once the card is played, until you move */
  lift?: number;
  text: string;
  tok: readonly TokenLine[];
}

export type CardId =
  | 'crossover' | 'inout' | 'hesi' | 'drive' | 'snatch' | 'spin'
  | 'stepback' | 'backout' | 'protect' | 'pump' | 'sizeup' | 'setshot';

export const CARDS: Record<CardId, CardDef> = {
  crossover: { name: 'Crossover', cost: 1, dribble: true, offBalance: true, text: '+3 Space, or +5 as your first card this phase. Knock him off-balance.', tok: [[['sep', '+5/+3', 'gain'], ['offBalance', 'Off-balance']]] },
  inout: { name: 'In-and-Out', cost: 1, dribble: true, offBalance: true, draw: 1, text: 'Knock him off-balance. Draw 1.', tok: [[['offBalance', 'Off-balance'], ['draw', '+1']]] },
  hesi: { name: 'Hesitation', cost: 1, doubles: true, freeze: true, dribble: true, text: 'Double the Space you made this phase.', tok: [[['sep', 'x2 phase']]] },
  drive: { name: 'Drive', cost: 0, spend: 3, move: 'in', text: 'Spend 3 Space to move in a zone. If he is off-balance, remove off-balance instead of spending Space.', tok: [[['sep', '-3'], 'or', ['offBalance', 'Off-balance', 'usedUp'], ['in', '']]] },
  snatch: { name: 'Snatch Back', cost: 1, use: true, text: 'Remove off-balance: +7 Space.', tok: [[['offBalance', 'Off-balance', 'usedUp'], 'then', ['sep', '+7', 'gain']]] },
  spin: { name: 'Spin Move', cost: 2, clears: true, text: 'Remove off-balance and clear all Pressure. If he is not off-balance: -2 Pressure.', tok: [[['offBalance', 'Off-balance', 'usedUp'], 'then', ['press', 'clear']], ['or', ['press', '-2']]] },
  stepback: { name: 'Stepback', cost: 1, move: 'out', lift: 15, text: '+5 Space. Move out a zone: your maximum shot there is +15% until you move. Inside the Arc only.', tok: [[['sep', '+5', 'gain'], ['out', '']], [['ball', 'max +15%']]] },
  backout: { name: 'Back It Out', cost: 1, clears: true, move: 'out', text: '-6 Pressure. Move out a zone. Inside the Arc only.', tok: [[['press', '-6'], ['out', '']]] },
  protect: { name: 'Protect the Ball', cost: 1, clears: true, text: '-5 Pressure.', tok: [[['press', '-5']]] },
  pump: { name: 'Pump Fake', cost: 0, offBalance: true, needsHeat: true, text: 'Only when his Pressure is higher than your Space: knock him off-balance.', tok: [[['press', '> Space'], 'then', ['offBalance', 'Off-balance']]] },
  setshot: { name: 'Set Shot', cost: 2, lift: 15, text: 'Your maximum shot from where you stand is +15% until you move.', tok: [[['ball', 'max +15%']]] },
  sizeup: { name: 'Size Up', cost: 1, draw: 2, text: 'Draw 2. Free as your first card this phase.', tok: [[['draw', '+2'], ['mom', '0 first']]] },
};

export const DECK: readonly CardId[] = ['crossover', 'crossover', 'inout', 'hesi', 'drive', 'drive', 'snatch', 'spin', 'stepback', 'stepback', 'backout', 'protect', 'protect', 'pump', 'sizeup'];
