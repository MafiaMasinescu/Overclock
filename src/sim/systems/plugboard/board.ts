export const jackKinds = {
  start: 'program-out',
  next: 'program-out',
  send: 'program-in',
  add: 'program-in',
  subtract: 'program-in',
  multiply: 'program-in',
  print: 'program-in',
  repeat: 'program-in',
  left: 'digit-in',
  right: 'digit-in',
  first: 'digit-in',
  second: 'digit-in',
  value: 'digit-out',
  a: 'digit-out',
  b: 'digit-out',
  x: 'digit-out',
  v: 'digit-out',
  dt: 'digit-out',
  gravityStep: 'digit-out',
} as const;

export type UnitId = 'initiator' | 'transmitter' | 'functionTable' | 'multiplier' | 'printer'
  | 'A1' | 'A2' | 'A3' | 'A4';
export type JackName = keyof typeof jackKinds;
export type JackId = `${UnitId}/${JackName}`;

export interface Cable {
  from: JackId;
  to: JackId;
}

export type Board = Partial<Record<UnitId, readonly JackName[]>>;
export type Digits = Partial<Record<JackId, number>>;

export const accumulatorJacks = ['add', 'subtract', 'left', 'right', 'value', 'next'] as const;
