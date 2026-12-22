import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';

export const ID = 'ch5-mechanics';
export const POLICIES = [
  'ch5-inference-p95', 'ch5-inference-concurrency', 'ch5-mixed-precision',
  'ch5-all-reduce', 'ch5-grid-reserve', 'ch5-export-compliance',
] as const;
export type Policy = typeof POLICIES[number];
export type HasFeature = (state: GameState, feature: string) => boolean;

interface ChapterState {
  policies: Partial<Record<Policy, true>>;
  chargeWs: Record<number, number>;
  p95Sec: number | null;
  mode?: 'training' | 'inference';
  downtimeSec: number;
  water: { sampledSec: number; drawnL: number; consumedL: number; audited: boolean };
}

export const readChapter = (state: GameState) => state.systems[ID] as ChapterState | undefined;
export const chapter = (state: GameState) => (state.systems[ID] ??= {
  policies: {}, chargeWs: {}, p95Sec: null, downtimeSec: 0,
  water: { sampledSec: 0, drawnL: 0, consumedL: 0, audited: false },
}) as ChapterState;

export function workload(def: TaskDef) {
  if (!def.id.startsWith('ch5-')) return;
  if (def.tags.includes('inference')) return 'inference';
  if (def.tags.includes('training') || def.tags.includes('memory')) return 'training';
}
