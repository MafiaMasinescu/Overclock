import type { GameState } from '../../state';

export type HasFeature = (state: GameState, feature: string) => boolean;

export interface Settings {
  clusterScheduling?: boolean;
  virtualization?: boolean;
  gridScheduling?: boolean;
}

export const ID = 'ch3-mechanics';

export function readSettings(state: GameState): Settings | undefined {
  return state.systems[ID] as Settings | undefined;
}
