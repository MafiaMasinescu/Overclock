import type { ModuleDef, ModuleStats, TaskDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { playerEraId } from '../campaign';
import type { Connectivity } from '../hardware';
import { rackCommands } from './layout';
import { ID, readSettings, type HasFeature, type Settings } from './state';
import { CLUSTER, createCh3Workloads, GRAPHICS, SMP } from './workloads';

export const CH3_ARCHITECTURES = ['ch3-beowulf-cluster', 'ch3-smp'];

export function createCh3Mechanics(tasks: readonly TaskDef[], connectivity: Connectivity, has: HasFeature) {
  function register(place: CommandHandler, connect: CommandHandler): SimSystem {
    const gate = (feature: string, handler: CommandHandler): CommandHandler => (state, cmd, ctx) =>
      has(state, feature) ? handler(state, cmd, ctx) : { ok: false, error: 'ch3.error.locked' };
    const toggle = (feature: string, key: keyof Settings) => gate(feature, (state, { enabled }) => {
      if (typeof enabled !== 'boolean') return { ok: false, error: 'ch3.error.toggle' };
      const settings = readSettings(state) ?? (state.systems[ID] = {});
      settings[key] = enabled;
      return { ok: true };
    });
    const { replicate, expand } = rackCommands(place, connect);
    return {
      id: ID,
      commands: {
        'ch3/replicateRack': gate('rack-layout', replicate),
        'ch3/expandFacility': gate('facility-layout', expand),
        'ch3/setVirtualization': toggle('virtualization', 'virtualization'),
        'ch3/setClusterScheduling': toggle('cluster-scheduling', 'clusterScheduling'),
        'ch3/setGridScheduling': toggle('grid-scheduling', 'gridScheduling'),
      },
      step() {},
    };
  }

  return {
    ...createCh3Workloads(tasks, connectivity, has),
    register,
    modifyStats(state: GameState, def: ModuleDef, stats: ModuleStats): ModuleStats {
      if (def.id === GRAPHICS && !has(state, 'graphics-acceleration')) return { ...stats, compute: 0 };
      if ((def.id === CLUSTER && !has(state, 'cluster-computing')) ||
          (def.id === SMP && !has(state, 'smp-shared-memory'))) {
        return { ...stats, compute: 0, memory: 0, bandwidth: 0 };
      }
      return stats;
    },
    marketFactor(state: GameState, def: TaskDef): number | undefined {
      if (playerEraId(state).startsWith('ch3-') && def.id.startsWith('ch3-') &&
          def.tags.includes('WEB') && has(state, 'dotcom-market-correction')) {
        return state.calendar.year < 2000 ? 1.1 : 0.9;
      }
    },
  };
}
