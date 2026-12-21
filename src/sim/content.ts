/** The minimal content the simulation needs. Content data files must match these shapes exactly. */
export interface SimEra {
  id: string;
  chapter: number;
  startYear: number;
  /** Inclusive: the era is overdue once the calendar year passes this one. */
  endYear: number;
  /** Calendar days that pass per second of sim time. */
  daysPerSecond: number;
}

export interface SimContent {
  eras: SimEra[];
}
