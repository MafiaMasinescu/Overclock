/**
 * Campaign skeleton: every chapter and generation on the timeline (T0.3).
 * Years follow GDD section 24; Ch5 is about 2020-2032, Ch6/Ch7/Epilog are speculative.
 * Calendar matches src/sim/clock.ts: integer years, endYear INCLUSIVE, 365-day years, next.startYear = prev.endYear + 1.
 * The Prolog is a self-contained mini-game outside the calendar: a ChapterDef with no EraDef.
 * Minutes follow the PLAN budget (45/60/75/85/90/100/130/105, prolog 10 + epilog 20 = ~12 h at 1x).
 * `daysPerSecond` is derived: the era's calendar span fits its target minutes at 1x speed.
 * Names are i18n keys only (era.<chapter>.g<n>.name); the comment next to each row is the historical label.
 */
import type { ChapterDef, EraDef, PaletteId } from './schema';

const DAYS_PER_YEAR = 365;
/** Sim tick length (src/sim/clock.ts TICK_MS = 100). Content does not import sim, so the value is repeated here. */
const TICK_SECONDS = 0.1;

/**
 * In-game days per real second so that startYear..endYear (inclusive) is consumed in exactly
 * round(minutes × 600) sim ticks at 1x. Not rounded: a rounded rate drifts by whole ticks, so the
 * era-overdue event would fire one tick late. The 1e-9 nudge (up only) keeps float summation error
 * over a full era (about 1e-9 days) from landing the crossing one tick late; it moves the end by
 * about 1e-5 of a tick.
 */
export function daysPerSecondFor(startYear: number, endYear: number, minutes: number): number {
  const days = (endYear - startYear + 1) * DAYS_PER_YEAR;
  const ticks = Math.round(minutes * 600);
  return (days / (ticks * TICK_SECONDS)) * (1 + 1e-9);
}

interface EraRow {
  /** -1 prolog, 0..7, 8 epilog. */
  readonly chapter: number;
  readonly gen: number;
  readonly start: number;
  readonly end: number;
  readonly minutes: number;
  readonly palette: PaletteId;
}

/** Row order is timeline order. Each row is one generation. */
const ROWS: readonly EraRow[] = [
  // Ch0 Foundations 1946-1958
  { chapter: 0, gen: 1, start: 1946, end: 1948, minutes: 12, palette: 'amber-crt' }, // Vacuum tube system
  { chapter: 0, gen: 2, start: 1949, end: 1951, minutes: 11, palette: 'amber-crt' }, // Stored-program architecture
  { chapter: 0, gen: 3, start: 1952, end: 1954, minutes: 11, palette: 'amber-crt' }, // Core memory mainframes
  { chapter: 0, gen: 4, start: 1955, end: 1957, minutes: 11, palette: 'amber-crt' }, // Discrete transistor system

  // Ch1 Integrated Circuits 1958-1971
  { chapter: 1, gen: 1, start: 1958, end: 1960, minutes: 12, palette: 'green-terminal' }, // Planar process
  { chapter: 1, gen: 2, start: 1961, end: 1963, minutes: 15, palette: 'green-terminal' }, // SSI logic
  { chapter: 1, gen: 3, start: 1964, end: 1967, minutes: 18, palette: 'green-terminal' }, // MSI and TTL platform
  { chapter: 1, gen: 4, start: 1968, end: 1970, minutes: 15, palette: 'green-terminal' }, // MOS integration

  // Ch2 Microprocessor Revolution 1971-1990
  { chapter: 2, gen: 1, start: 1971, end: 1975, minutes: 12, palette: 'pcb' }, // 4/8-bit microprocessors (10 um)
  { chapter: 2, gen: 2, start: 1976, end: 1980, minutes: 15, palette: 'pcb' }, // 16-bit and personal computers (6 um)
  { chapter: 2, gen: 3, start: 1981, end: 1984, minutes: 16, palette: 'pcb' }, // 32-bit, RISC and CISC (3 um)
  { chapter: 2, gen: 4, start: 1985, end: 1987, minutes: 16, palette: 'pcb' }, // CMOS workstations (1.5 um)
  { chapter: 2, gen: 5, start: 1988, end: 1989, minutes: 16, palette: 'pcb' }, // Cache and pipelining (1 um)

  // Ch3 Networked Compute 1990-2005
  { chapter: 3, gen: 1, start: 1990, end: 1994, minutes: 20, palette: 'rack' }, // Superscalar servers (800 nm)
  { chapter: 3, gen: 2, start: 1995, end: 1998, minutes: 22, palette: 'rack' }, // Web and clusters (350 nm)
  { chapter: 3, gen: 3, start: 1999, end: 2001, minutes: 22, palette: 'rack' }, // Programmable GPUs (180 nm)
  { chapter: 3, gen: 4, start: 2002, end: 2004, minutes: 21, palette: 'rack' }, // Virtualization and grids (90 nm)

  // Ch4 Power Wall and Accelerators 2005-2020
  { chapter: 4, gen: 1, start: 2005, end: 2008, minutes: 22, palette: 'rack' }, // Multicore (65 nm)
  { chapter: 4, gen: 2, start: 2009, end: 2011, minutes: 23, palette: 'rack' }, // GPGPU and SSD (32 nm)
  { chapter: 4, gen: 3, start: 2012, end: 2015, minutes: 23, palette: 'modern' }, // FinFET and cloud (14 nm)
  { chapter: 4, gen: 4, start: 2016, end: 2019, minutes: 22, palette: 'modern' }, // Accelerators and FPGA (7 nm)

  // Ch5 Chiplets, AI and Angstrom 2020-2032
  { chapter: 5, gen: 1, start: 2020, end: 2023, minutes: 25, palette: 'modern' }, // 5 nm and chiplets
  { chapter: 5, gen: 2, start: 2024, end: 2026, minutes: 25, palette: 'modern' }, // 3 nm, GAAFET and HBM
  { chapter: 5, gen: 3, start: 2027, end: 2029, minutes: 25, palette: 'modern' }, // 2 nm, High-NA EUV, backside power
  { chapter: 5, gen: 4, start: 2030, end: 2031, minutes: 25, palette: 'modern' }, // Angstrom classes

  // Ch6 Beyond Silicon 2032-2048 (speculative)
  { chapter: 6, gen: 1, start: 2032, end: 2035, minutes: 26, palette: 'modern' }, // 2D materials and CFET
  { chapter: 6, gen: 2, start: 2036, end: 2038, minutes: 26, palette: 'modern' }, // Silicon photonics
  { chapter: 6, gen: 3, start: 2039, end: 2041, minutes: 26, palette: 'modern' }, // Neuromorphic and in-memory compute
  { chapter: 6, gen: 4, start: 2042, end: 2044, minutes: 26, palette: 'modern' }, // 3D monolithic stacks
  { chapter: 6, gen: 5, start: 2045, end: 2047, minutes: 26, palette: 'modern' }, // Reversible and cryogenic logic

  // Ch7 Quantum 2048-2065 (speculative)
  { chapter: 7, gen: 1, start: 2048, end: 2051, minutes: 26, palette: 'violet-quantum' }, // Noisy qubits
  { chapter: 7, gen: 2, start: 2052, end: 2055, minutes: 26, palette: 'violet-quantum' }, // Error-corrected logical qubits
  { chapter: 7, gen: 3, start: 2056, end: 2059, minutes: 26, palette: 'violet-quantum' }, // Quantum accelerator racks
  { chapter: 7, gen: 4, start: 2060, end: 2064, minutes: 27, palette: 'violet-quantum' }, // Fault-tolerant machines

  // Epilog: physical limits and the Singularity, 2065-2100 (speculative)
  { chapter: 8, gen: 1, start: 2065, end: 2099, minutes: 20, palette: 'violet-quantum' },
];

function chapterId(chapter: number): string {
  if (chapter === -1) return 'prolog';
  if (chapter === 8) return 'epilog';
  return `ch${chapter}`;
}

/** `era.ch0.g1.name`, `era.epilog.name` (the prolog has no era). */
function eraNameKey(chapter: number, gen: number): string {
  if (chapter === 8) return 'era.epilog.name';
  return `era.ch${chapter}.g${gen}.name`;
}

function eraId(chapter: number, gen: number): string {
  if (chapter === 8) return 'epilog';
  return `ch${chapter}-g${gen}`;
}

export const ERAS: readonly EraDef[] = ROWS.map((r) => ({
  id: eraId(r.chapter, r.gen),
  chapter: r.chapter,
  startYear: r.start,
  endYear: r.end,
  daysPerSecond: daysPerSecondFor(r.start, r.end, r.minutes),
  nameKey: eraNameKey(r.chapter, r.gen),
  generationIndex: r.gen,
  palette: r.palette,
  targetMinutes: r.minutes,
}));

/** Calendar chapters (0..8) are derived from their eras. */
const CALENDAR_CHAPTERS: readonly ChapterDef[] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => {
  const eras = ERAS.filter((e) => e.chapter === index);
  const first = eras[0];
  const last = eras[eras.length - 1];
  if (!first || !last) throw new Error(`campaign: chapter ${index} has no eras`);
  return {
    id: chapterId(index),
    index,
    nameKey: `chapter.${chapterId(index)}.name`,
    years: { start: first.startYear, end: last.endYear },
    targetMinutes: eras.reduce((sum, e) => sum + e.targetMinutes, 0),
    generations: eras.map((e) => e.id),
  };
});

/** The Prolog is a self-contained mini-game (computing room, 1946) outside the calendar: no era. */
const PROLOG: ChapterDef = {
  id: 'prolog',
  index: -1,
  nameKey: 'chapter.prolog.name',
  years: { start: 1946, end: 1946 },
  targetMinutes: 10,
  generations: [],
  offCalendar: true,
};

export const CHAPTERS: readonly ChapterDef[] = [PROLOG, ...CALENDAR_CHAPTERS];
