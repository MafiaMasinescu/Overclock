import type { GameState } from '../../state';
import type { HardwareState } from '../hardware';

export const ID = 'ch4-mechanics';
export type HasFeature = (state: GameState, feature: string) => boolean;
export type CloudMode = 'dedicated' | 'elastic' | 'containers';

interface ChapterState {
  settings: Record<string, boolean>;
  cloud: CloudMode;
  coldSites: number[];
  flashWrites: Record<number, number>;
  miningQuote?: number;
  profile?: { taskId: string; stages: { id: string; serialFraction: number; fourCoreSpeedup: number }[] };
  pue?: { itW: number; facilityW: number; ratio: number | null };
}

export const readChapter = (state: GameState) => state.systems[ID] as ChapterState | undefined;
export const chapter = (state: GameState) => (state.systems[ID] ??= {
  settings: {}, cloud: 'dedicated', coldSites: [], flashWrites: {},
}) as ChapterState;
export const hardware = (state: GameState) => state.systems.hardware as HardwareState;
