import { finite, integer, list, record, ref, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import { MUSEUM_LIMIT } from './state';

export function validateCampaignSave(
  state: GameState,
  eras: ReadonlyMap<string, number>,
  modules: { has(id: string): boolean },
): void {
  if (state.systems.campaign === undefined) return;
  const saved = record(state.systems.campaign, 'campaign');
  const player = ref(saved.playerEraId, eras, 'campaign.playerEraId');
  integer(saved.lagYears, 'campaign.lagYears', 1 - eras.size, eras.size - 1);
  const transitions = integer(saved.transitions, 'campaign.transitions');
  requireSave(typeof saved.finished === 'boolean', 'campaign.finished');
  requireSave(!saved.finished || (eras.get(player) === eras.size - 1 && saved.pending === null), 'campaign.finished');
  for (const uid of list(saved.retrofitted, 'campaign.retrofitted')) integer(uid, 'campaign.retrofitted uid', 1);
  const museum = list(saved.museum, 'campaign.museum');
  requireSave(museum.length === Math.min(transitions, MUSEUM_LIMIT), 'campaign.museum length');
  for (const value of museum) {
    const entry = record(value, 'museum entry');
    ref(entry.eraId, eras, 'museum.eraId');
    integer(entry.year, 'museum.year', Number.MIN_SAFE_INTEGER);
    for (const value of list(entry.modules, 'museum.modules')) {
      const module = record(value, 'museum module');
      integer(module.uid, 'museum module.uid', 1);
      requireSave(typeof module.defId === 'string', 'museum module.defId');
      integer(module.x, 'museum module.x');
      integer(module.y, 'museum module.y');
      integer(module.rot, 'museum module.rot', 0, 3);
    }
    const metrics = record(entry.metrics, 'museum.metrics');
    for (const key of ['usefulFlops', 'powerDemandW', 'maxTempC', 'cash']) finite(metrics[key], `museum.metrics.${key}`);
  }
  if (saved.pending === null) return;
  const pending = record(saved.pending, 'campaign.pending');
  requireSave(pending.fromEraId === player, 'campaign.pending.fromEraId');
  const next = eras.get(player)! + 1;
  if (next === eras.size) requireSave(pending.toEraId === null, 'campaign.pending.toEraId');
  else requireSave(eras.get(ref(pending.toEraId, eras, 'campaign.pending.toEraId')) === next, 'campaign.pending.toEraId');

  const seen = new Set<number>();
  const actions = ['keep', 'retrofit', 'salvage'];
  for (const value of list(pending.modules, 'campaign.pending.modules')) {
    const entry = record(value, 'campaign.pending module');
    const uid = integer(entry.uid, 'campaign.pending module.uid', 1);
    requireSave(!seen.has(uid), 'campaign.pending module.uid');
    seen.add(uid);
    ref(entry.defId, modules, 'campaign.pending module.defId');
    requireSave(entry.classification === 'compatible' || entry.classification === 'retrofit' ||
      entry.classification === 'obsolete', 'campaign.pending module.classification');
    requireSave(typeof entry.recommended === 'string' && actions.includes(entry.recommended), 'campaign.pending module.recommended');
    requireSave(entry.choice === null || (typeof entry.choice === 'string' && actions.includes(entry.choice)), 'campaign.pending module.choice');
    requireSave(![entry.choice, entry.recommended].includes('retrofit') ||
      entry.classification === 'retrofit', 'campaign.pending module action');
    finite(entry.retrofitCost, 'campaign.pending module.retrofitCost', 0);
    finite(entry.salvageRefund, 'campaign.pending module.salvageRefund', 0);
  }
}
