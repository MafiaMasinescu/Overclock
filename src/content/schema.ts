/**
 * Content schema: the shape of every data file under src/content.
 * No player-facing text lives here or in the data: only i18n keys (e.g. `era.ch0.g1.name`).
 * Pure types, no runtime code, no imports from sim/ui.
 */

export type EraId = string;
export type ChapterId = string;
export type ModuleId = string;
export type TaskId = string;
export type ResearchId = string;
export type EventId = string;
/** An i18n key such as `era.ch0.g1.name`. */
export type TextKey = string;
/** Something a task can leave behind that research may require (e.g. `evidence-tube-failure-log`). */
export type EvidenceId = string;

/** A range of eras, inclusive, expressed with era ids (resolved against the campaign order). */
export interface EraRange {
  readonly from: EraId;
  readonly to: EraId;
}

/** Era theme ids; the render/UI layer maps them to concrete themes. */
export type PaletteId =
  | 'amber-crt'
  | 'green-terminal'
  | 'pcb'
  | 'rack'
  | 'modern'
  | 'violet-quantum';

/**
 * One generation on the campaign timeline.
 * The first five fields are consumed by the sim (see DECISIONS Q22); the rest is content.
 */
export interface EraDef {
  readonly id: EraId;
  /** Chapter index: 0..7 chapters, 8 epilog (the prolog, -1, has no era). */
  readonly chapter: number;
  /** Integer calendar years; `endYear` is INCLUSIVE (years are 365 days); next.startYear = prev.endYear + 1. */
  readonly startYear: number;
  readonly endYear: number;
  /** In-game days per real second at 1x speed. */
  readonly daysPerSecond: number;
  readonly nameKey: TextKey;
  /** 1-based position inside the chapter. */
  readonly generationIndex: number;
  readonly palette: PaletteId;
  /** Intended real minutes of play at 1x. */
  readonly targetMinutes: number;
  /** Maximum age of a placed module entering this era, in timeline generations. */
  readonly obsoleteAfterGenerations?: number;
}

export interface ChapterDef {
  readonly id: ChapterId;
  /** -1 prolog, 0..7 chapters, 8 epilog. */
  readonly index: number;
  readonly nameKey: TextKey;
  readonly years: { readonly start: number; readonly end: number };
  readonly targetMinutes: number;
  /** Ordered era ids. 3-5 for chapters 0..7, exactly 1 for the epilog, empty for the off-calendar prolog. */
  readonly generations: readonly EraId[];
  /** Prolog only: a self-contained mini-game outside the calendar; it has no eras. */
  readonly offCalendar?: boolean;
}

export type Side = 'n' | 'e' | 's' | 'w';

/** Which sides of an unrotated module expose a port, per network (power and data are separate nets). */
export interface ModulePorts {
  readonly power: readonly Side[];
  readonly data: readonly Side[];
}

/** All optional: a module lists only the stats it has. Units are sim units, tuned per era. */
export interface ModuleStats {
  readonly compute?: number;
  readonly memory?: number;
  readonly powerSupply?: number;
  readonly powerDraw?: number;
  readonly heat?: number;
  readonly cooling?: number;
  /** Manhattan radius (cells) in which `cooling` applies. */
  readonly coolingRadius?: number;
  /** 0..1 chance-free reliability factor (1 = never fails). */
  readonly reliability?: number;
  readonly bandwidth?: number;
}

export type ModuleStatName = keyof ModuleStats;

export interface ModuleDef {
  readonly id: ModuleId;
  readonly nameKey: TextKey;
  readonly descKey: TextKey;
  readonly chapter: number;
  /** Era in which the module becomes available (if `unlockedBy` is null) or can first be researched. */
  readonly era: EraId;
  readonly size: { readonly w: number; readonly h: number };
  readonly rotatable: boolean;
  readonly cost: number;
  /** Maintenance cost per game minute. */
  readonly upkeepPerMin: number;
  readonly ports: ModulePorts;
  readonly stats: ModuleStats;
  readonly tags: readonly string[];
  /** Research id that unlocks this module, or null when available from the start of `era`. */
  readonly unlockedBy: ResearchId | null;
}

export type TaskKind = 'service' | 'project' | 'experiment';

export interface TaskStageDef {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly work: number;
  readonly minCompute?: number;
  readonly memory?: number;
}

export interface TaskDef {
  readonly id: TaskId;
  readonly kind: TaskKind;
  readonly nameKey: TextKey;
  readonly eraRange: EraRange;
  readonly tags: readonly string[];
  /** Operations needed to finish (sum of stages when `stages` is present). */
  readonly work: number;
  /** Minimum compute rate the task needs to make progress at all. */
  readonly minCompute: number;
  /** Memory the task holds while running. */
  readonly memory: number;
  /** Seconds (game time at 1x) until the deadline, or null when there is none. */
  readonly deadlineSec: number | null;
  readonly pay: number;
  readonly researchData: number;
  readonly reputation: number;
  /** Military projects can be refused (Q27); research evidence must also be obtainable from civil tasks. */
  readonly military: boolean;
  readonly stages?: readonly TaskStageDef[];
  readonly grantsEvidence?: readonly EvidenceId[];
}

export type ResearchTree = 'hardware' | 'software';

export type ResearchEffect =
  | {
      readonly type: 'modStat';
      /** A module id, a tag written `tag:<name>`, or `*` for every module. */
      readonly target: string;
      readonly stat: ModuleStatName;
      readonly mul: number;
    }
  | { readonly type: 'unlockModule'; readonly id: ModuleId }
  | { readonly type: 'unlockFeature'; readonly feature: string };

export interface ResearchDef {
  readonly id: ResearchId;
  readonly tree: ResearchTree;
  readonly nameKey: TextKey;
  readonly descKey: TextKey;
  readonly era: EraId;
  readonly costRD: number;
  readonly costCash: number;
  readonly timeSec: number;
  readonly prerequisites: readonly ResearchId[];
  /** 1 = deterministic. Below 1 it is an experiment; failure yields Diagnostic Data. */
  readonly successChance: number;
  /** Researching one member locks the others of the same group. */
  readonly exclusiveGroup?: string;
  readonly requiresEvidence?: readonly EvidenceId[];
  readonly effects: readonly ResearchEffect[];
}

export type EventEffect =
  | { readonly type: 'cash'; readonly amount: number }
  | { readonly type: 'researchData'; readonly amount: number }
  | { readonly type: 'reputation'; readonly amount: number }
  | {
      readonly type: 'tempModStat';
      readonly target: string;
      readonly stat: ModuleStatName;
      readonly mul: number;
      readonly durationSec: number;
    }
  | { readonly type: 'ambientHeat'; readonly deltaC: number; readonly durationSec: number };

export interface EventDef {
  readonly id: EventId;
  readonly nameKey: TextKey;
  readonly descKey: TextKey;
  readonly eraRange: EraRange;
  /** Relative pick weight, > 0. */
  readonly weight: number;
  readonly effects: readonly EventEffect[];
}

export interface BenchmarkDef {
  readonly id: string;
  readonly durationSec: number;
  readonly minAvgUsefulFlops?: number;
  readonly minStability?: number;
  readonly maxTempC?: number;
  readonly forbidShutdown?: boolean;
}

export interface GenerationGoalDef {
  /** The generation the player is completing. */
  readonly eraId: EraId;
  readonly nameKey: TextKey;
  readonly research?: readonly ResearchId[];
  readonly anyResearch?: readonly ResearchId[];
  readonly certifications?: readonly string[];
  readonly benchmarks?: readonly BenchmarkDef[];
  readonly completedTaskTags?: readonly string[];
  readonly minCash?: number;
  readonly minReputation?: number;
  /** Module ids requiring special treatment when leaving this era. */
  readonly retrofit?: readonly ModuleId[];
  readonly obsolete?: readonly ModuleId[];
}

export type SimEra = Pick<EraDef, 'id' | 'chapter' | 'startYear' | 'endYear' | 'daysPerSecond' | 'obsoleteAfterGenerations'>;

/** Calendar and catalogs accepted by the engine. Isolated systems can use just a timeline. */
export interface SimContent {
  readonly eras: readonly SimEra[];
  readonly modules?: readonly ModuleDef[];
  readonly tasks?: readonly TaskDef[];
  readonly research?: readonly ResearchDef[];
  readonly benchmarks?: readonly BenchmarkDef[];
}

export interface MetaUpgradeDef {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly descKey: TextKey;
  readonly limitKey: TextKey;
  /** Initial cost in Fundamental Insights. */
  readonly costInsights: number;
  readonly repeatable?: boolean;
}

export interface ChallengeDef {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly rulesKey: TextKey;
  readonly outcomeKey: TextKey;
}

/** Everything the game loads. */
export interface Content extends SimContent {
  readonly chapters: readonly ChapterDef[];
  readonly eras: readonly EraDef[];
  readonly modules: readonly ModuleDef[];
  readonly tasks: readonly TaskDef[];
  readonly research: readonly ResearchDef[];
  readonly events: readonly EventDef[];
  readonly goals?: readonly GenerationGoalDef[];
  readonly metaUpgrades?: readonly MetaUpgradeDef[];
  readonly challenges?: readonly ChallengeDef[];
}
