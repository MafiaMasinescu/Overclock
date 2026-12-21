import type { PlacedModule } from '../hardware';
import type { GameState } from '../../state';

export const MUSEUM_LIMIT = 64;

export type Compatibility = 'compatible' | 'retrofit' | 'obsolete';
export type ModuleAction = 'keep' | 'retrofit' | 'salvage';

export interface TransitionModule {
  uid: number;
  defId: string;
  classification: Compatibility;
  retrofitCost: number;
  salvageRefund: number;
  recommended: ModuleAction;
  choice: ModuleAction | null;
}

export interface PendingTransition {
  fromEraId: string;
  toEraId: string | null;
  modules: TransitionModule[];
}

export interface MuseumEntry {
  eraId: string;
  year: number;
  modules: PlacedModule[];
  metrics: {
    usefulFlops: number;
    powerDemandW: number;
    maxTempC: number;
    cash: number;
  };
}

export interface CampaignState {
  playerEraId: string;
  /** Signed difference between timeline indices, even when the player is ahead. */
  lagYears: number;
  pending: PendingTransition | null;
  museum: MuseumEntry[];
  /** Uids adapted for the current player generation. */
  retrofitted: number[];
  transitions: number;
  finished: boolean;
  chapterStart?: { chapter: number; state: GameState };
}

export function captureChapterStart(state: GameState, chapter: number): void {
  const campaign = ensureCampaignState(state);
  if (campaign.chapterStart?.chapter === chapter) return;
  const { chapterStart: _previous, ...progress } = campaign;
  const snapshot = { ...state, systems: { ...state.systems, campaign: progress } };
  delete snapshot.pendingMs;
  campaign.chapterStart = { chapter, state: structuredClone(snapshot) };
}

export function readCampaignState(state: GameState): Readonly<CampaignState> | undefined {
  return state.systems.campaign as CampaignState | undefined;
}

export function playerEraId(state: GameState): string {
  return readCampaignState(state)?.playerEraId ?? state.calendar.eraId;
}

export function ensureCampaignState(state: GameState): CampaignState {
  return (state.systems.campaign ??= {
    playerEraId: state.calendar.eraId,
    lagYears: 0,
    pending: null,
    museum: [],
    retrofitted: [],
    transitions: 0,
    finished: false,
  }) as CampaignState;
}

/** Call after the dev command has installed the destination calendar date. */
export function syncCampaignToEra(state: GameState): void {
  const campaign = ensureCampaignState(state);
  campaign.playerEraId = state.calendar.eraId;
  campaign.lagYears = 0;
  campaign.pending = null;
  campaign.retrofitted = [];
  campaign.finished = false;
}
