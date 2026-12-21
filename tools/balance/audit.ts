/**
 * Balance audit for OVERCLOCK v2. Static: it reads `src/content` and the sim formulas and changes no game data.
 * Run:    npx tsx tools/balance/audit.ts
 * Writes: docs/balance/2026-12-21-audit.md (Romanian report)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT } from '../../src/content/index';
import type { ModuleDef, ResearchDef, TaskDef, GenerationGoalDef } from '../../src/content/schema';
import { stageRate } from '../../src/sim/systems/tasks/compute';
import { snapshotStages } from '../../src/sim/systems/tasks/state';
import { TASK_TUNING } from '../../src/sim/systems/tasks/tuning';
import { HW_TUNING as T } from '../../src/sim/systems/hardware/tuning';
import {
  GRID_CELLS, GRID_LIMIT, cellsOf, coolingToHold, drawW, hasSupplyRole, isCompute, isCooling, isMemory, isSupply,
  coolingScaleNeeded, planEra, pickKit, supplyW, usefulWith, type Plan,
} from './layout';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPORT = resolve(HERE, '../../docs/balance/2026-12-21-audit.md');
const RERUN = 'npx tsx tools/balance/audit.ts';
const FLOPS_PER_UNIT = TASK_TUNING.flopsPerUnit;
const SHUTDOWN_C = T.thermal.shutdownC;
/** Share of civil pay that can go to hardware, research and cash reserve (same 85 % as reachability.test.ts). */
const POOL_SHARE = 0.85;
const SERVICE_COMPLETIONS = 3;

type Cat = 'P' | 'H' | 'C' | 'M' | 'T' | 'B' | 'O';
type Sev = 1 | 2 | 3;
interface Flag {
  cat: Cat;
  sev: Sev;
  kind: string;
  id: string;
  era: string;
  num: string;
  sug: string;
}

const CAT_NAME: Record<Cat, string> = {
  P: 'Putere', H: 'Căldură', C: 'Calcul', M: 'Memorie', T: 'Timp', B: 'Bani', O: 'Ciudățenii',
};
const CAT_ORDER: Cat[] = ['P', 'H', 'C', 'M', 'T', 'B', 'O'];
const SEV_NAME: Record<Sev, string> = { 1: 'ridicată', 2: 'medie', 3: 'scăzută' };

// ---------- helpers ----------

function fmt(x: number): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '-∞';
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a >= 1e4 || a < 0.01) return x.toExponential(1).replace('e+', 'e');
  return String(Number(x.toPrecision(3)));
}
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const mean = (xs: number[]): number => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

const flags: Flag[] = [];
const flag = (cat: Cat, sev: Sev, kind: string, id: string, era: string, num: string, sug: string): void => {
  flags.push({ cat, sev, kind, id, era, num, sug });
};

// ---------- indexes ----------

const ERAS = CONTENT.eras;
const eraIndex = new Map(ERAS.map((e, i) => [e.id, i] as const));
const researchById = new Map<string, ResearchDef>(CONTENT.research.map((r) => [r.id, r]));
const moduleById = new Map<string, ModuleDef>(CONTENT.modules.map((m) => [m.id, m]));
const goalByEra = new Map<string, GenerationGoalDef>((CONTENT.goals ?? []).map((g) => [g.eraId, g]));
const idxOf = (eraId: string): number => eraIndex.get(eraId) ?? Number.POSITIVE_INFINITY;

/** First era index in which a module can be placed: its era, or the era of the research that unlocks it. */
function moduleFirst(m: ModuleDef): number {
  const r = m.unlockedBy ? researchById.get(m.unlockedBy) : undefined;
  return r ? Math.max(idxOf(m.era), idxOf(r.era)) : idxOf(m.era);
}
const availableIn = (i: number): ModuleDef[] => CONTENT.modules.filter((m) => moduleFirst(m) <= i);
const taskFrom = (t: TaskDef): number => idxOf(t.eraRange.from);
const taskTo = (t: TaskDef): number => idxOf(t.eraRange.to);
const tasksIn = (i: number): TaskDef[] => CONTENT.tasks.filter((t) => taskFrom(t) <= i && i <= taskTo(t));
const stagesOf = (t: TaskDef) => snapshotStages(t);
const memoryOf = (t: TaskDef): number => Math.max(...stagesOf(t).map((s) => s.memory));
const requiredCompute = (t: TaskDef): number => Math.max(...stagesOf(t).map((s) => s.minCompute));
const isCivil = (t: TaskDef): boolean => !t.military && t.kind !== 'experiment' && t.pay > 0;

/** Cash and research time of the research this goal still needs (cheapest branch of `anyResearch`). */
function goalResearch(goal: GenerationGoalDef, completed: Set<ResearchDef>): { cash: number; minutes: number } {
  const closure = (ids: readonly string[]): Set<ResearchDef> => {
    const out = new Set<ResearchDef>();
    const pending = [...ids];
    while (pending.length > 0) {
      const r = researchById.get(pending.pop()!);
      if (!r || out.has(r)) continue;
      out.add(r);
      pending.push(...r.prerequisites);
    }
    return out;
  };
  const required = goal.research ?? [];
  const options = goal.anyResearch && goal.anyResearch.length > 0
    ? goal.anyResearch.map((id) => closure([...required, id]))
    : [closure(required)];
  let chosen: ResearchDef[] = [];
  let chosenCash = Number.POSITIVE_INFINITY;
  for (const option of options) {
    const fresh = [...option].filter((r) => !completed.has(r));
    const cash = fresh.reduce((s, r) => s + r.costCash, 0);
    if (cash < chosenCash) {
      chosenCash = cash;
      chosen = fresh;
    }
  }
  for (const r of chosen) completed.add(r);
  return { cash: chosenCash, minutes: chosen.reduce((s, r) => s + r.timeSec, 0) / 60 };
}

// ---------- money pre-pass: civil pay pool, research, hardware budget per era ----------

interface EraMoney {
  poolCum: number;
  researchNew: number;
  researchMin: number;
  minCash: number;
  budget: number;
}
function moneyPass(): EraMoney[] {
  const completed = new Set<ResearchDef>();
  let poolCum = 0;
  let researchCum = 0;
  return ERAS.map((era, i) => {
    poolCum += CONTENT.tasks
      .filter((t) => taskFrom(t) === i && isCivil(t))
      .reduce((s, t) => s + t.pay * (t.kind === 'service' ? SERVICE_COMPLETIONS : 1), 0);
    const goal = goalByEra.get(era.id);
    const r = goal ? goalResearch(goal, completed) : { cash: 0, minutes: 0 };
    researchCum += r.cash;
    const minCash = goal?.minCash ?? 0;
    const budget = Math.max(0, POOL_SHARE * poolCum - researchCum - minCash);
    return { poolCum, researchNew: r.cash, researchMin: r.minutes, minCash, budget };
  });
}

// ---------- checks per era ----------

interface EraRecord {
  id: string;
  plan: Plan;
  budget: number;
  memNeed: number;
  income: number;
  upkeep: number;
  layoutCost: number;
}
const records: EraRecord[] = [];

function checkEra(i: number, money: EraMoney): void {
  const era = ERAS[i]!;
  const avail = availableIn(i);
  const tasks = tasksIn(i);
  const memNeed = tasks.length ? Math.max(...tasks.map(memoryOf)) : 0;
  const memTask = tasks.reduce<TaskDef | undefined>((best, t) => (!best || memoryOf(t) > memoryOf(best) ? t : best), undefined);
  const plan = planEra(avail, memNeed, money.budget);
  const kit = plan.kit;
  const m = plan.m;
  const S = kit.S;

  // 1. Power: cells of supply per main compute module, and for the plausible layout
  if (!S) {
    flag('P', 1, 'no-supply', era.id, era.id, 'nicio centrală (rol power, facility sau generation) în eră', 'adaugă o sursă de alimentare');
  } else {
    const perCell = supplyW(S) / cellsOf(S);
    const newCompute = avail.filter((d) => isCompute(d) && moduleFirst(d) === i).sort((a, b) => drawW(b) - drawW(a));
    const mains = newCompute.length > 0 ? newCompute : kit.C ? [kit.C] : [];
    for (const d of mains) {
      const need = Math.ceil(drawW(d) / perCell);
      if (need > GRID_LIMIT * GRID_CELLS) {
        flag('P', 1, 'kit-cells', d.id, era.id,
          `consum ${fmt(d.stats.powerDraw!)} unități (${fmt(drawW(d) / 1000)} kW) = ${need} celule de alimentare (${pct(need / GRID_CELLS)} din grid) cu ${S.id}; centrala maximă ${fmt(supplyW(S) / 1000)} kW, consumul e ×${fmt(drawW(d) / supplyW(S))} față de ea`,
          `powerSupply ≥ ${fmt(d.stats.powerDraw! / 16)} unități pe modul 2×2 (≈ consum/16)`);
      }
    }
    const supplyCells = plan.build.counts.nS * cellsOf(S);
    if (supplyCells / GRID_CELLS > GRID_LIMIT) {
      flag('P', 2, 'plan-cells', 'layout plauzibil', era.id,
        `${supplyCells} celule de alimentare (${pct(supplyCells / GRID_CELLS)} din grid) pentru ${plan.build.counts.nC} module de calcul; consum kit ×${fmt(m.demandW / supplyW(S))} față de cea mai mare centrală`,
        'centrală cu mai mulți unități pe celulă sau consum mai mic în modulele de calcul');
    }
    if (m.pf < 0.98) {
      flag('P', 2, 'undersupplied', 'layout plauzibil', era.id, `alimentare ${pct(m.pf)} din cerere (sub-alimentat)`, 'mai multe celule de alimentare sau o centrală mai densă');
    }
  }

  // 2. Heat: each module at the first era where it exists (cooling available at that era, ideal power)
  const bestCooling = pickKit(avail).K;
  for (const d of avail.filter((x) => moduleFirst(x) === i && (x.stats.heat ?? 0) > 0)) {
    const hold = coolingToHold(d, pickKit(avail), SHUTDOWN_C);
    if (!hold) {
      const s = coolingScaleNeeded(d, avail, SHUTDOWN_C);
      flag('H', 1, 'no-hold', d.id, era.id,
        `căldură ${fmt(d.stats.heat!)}: nu rămâne sub ${SHUTDOWN_C} °C cu răcire ≤40% din grid (cel mai bun: ${bestCooling?.id ?? 'lipsă'}, ${fmt(bestCooling?.stats.cooling ?? 0)})`,
        s ? `răcire ×${s} pe modul (≈ ${fmt((bestCooling?.stats.cooling ?? 0) * s)} în loc de ${fmt(bestCooling?.stats.cooling ?? 0)}), sau căldură ≤ ${fmt(d.stats.heat! / 2)}` : `căldură ≤ ${fmt(d.stats.heat! / 2)}: nicio răcire disponibilă nu ajunge, nici la ×64`);
    } else if (kit.K && (hold.k * cellsOf(kit.K)) / GRID_CELLS > GRID_LIMIT) {
      flag('H', 2, 'cool-cells', d.id, era.id,
        `răcire ${hold.k} × ${kit.K.id} = ${pct((hold.k * cellsOf(kit.K)) / GRID_CELLS)} din grid`,
        'răcire mai puternică sau căldură mai mică');
    }
  }
  if (m.shutdowns > 0 || m.thermal < 0.98) {
    flag('H', m.thermal < 0.9 || m.shutdowns > 0 ? 1 : 2, 'layout-thermal', 'layout plauzibil', era.id,
      `factor termic ${fmt(m.thermal)}, vârf ${fmt(m.peakC)} °C, ${m.shutdowns} opriri, cu ${plan.build.counts.nK} răcitoare`,
      'răcire mai puternică (max 25% din grid) sau kit cu căldură mai mică');
  }

  // 3. Compute: plausible useful FLOPS vs minCompute of every task offered, and benchmark floors
  for (const t of tasks) {
    const req = requiredCompute(t);
    if (req <= 0) continue;
    const units = usefulWith(m, memoryOf(t)) / FLOPS_PER_UNIT;
    const ratio = units / req;
    if (ratio < 1) {
      flag('C', 1, 'impossible', t.id, era.id,
        `minCompute ${fmt(req)} u, layout ${fmt(units)} u (×${fmt(ratio)}); sub minim merge la ${pct(TASK_TUNING.belowMinFactor)} viteză`,
        `minCompute ≤ ${fmt(units * 0.8)} u sau sarcină în eră ulterioară`);
    } else if (ratio > 20) {
      flag('C', 3, 'trivial', t.id, era.id, `minCompute ${fmt(req)} u, layout ${fmt(units)} u (×${fmt(ratio)})`, `minCompute ≥ ${fmt(units / 5)} u`);
    }
  }
  const goal = goalByEra.get(era.id);
  for (const b of goal?.benchmarks ?? []) {
    const floor = b.minAvgUsefulFlops ?? 0;
    if (floor <= 0) continue;
    if (floor > m.contrib) {
      flag('C', 1, 'bench-impossible', b.id, era.id, `prag ${fmt(floor)} FLOPS, layout ${fmt(m.contrib)} FLOPS (×${fmt(m.contrib / floor)})`, `minAvgUsefulFlops ≤ ${fmt(m.contrib * 0.8)}`);
    } else if (m.contrib > 20 * floor) {
      flag('C', 3, 'bench-trivial', b.id, era.id, `prag ${fmt(floor)} FLOPS, layout ${fmt(m.contrib)} FLOPS (×${fmt(m.contrib / floor)})`, `minAvgUsefulFlops ≥ ${fmt(m.contrib / 5)}`);
    }
  }

  // 4. Memory: largest task vs memory reachable on the grid
  const memPerCell = kit.M ? kit.M.stats.memory! / cellsOf(kit.M) : 0;
  const reach = memPerCell * GRID_CELLS;
  if (memNeed > 0 && memTask) {
    if (memNeed > reach) {
      flag('M', 1, 'impossible', memTask.id, era.id, `memorie ${fmt(memNeed)} u, maximum pe grid ${fmt(reach)} u (${kit.M?.id ?? 'lipsă'})`, `memory ≤ ${fmt(reach * 0.8)} u`);
    } else if (memPerCell > 0 && memNeed / memPerCell > GRID_LIMIT * GRID_CELLS) {
      flag('M', 2, 'cells', memTask.id, era.id, `memorie ${fmt(memNeed)} u = ${Math.ceil(memNeed / memPerCell)} celule (${pct(memNeed / memPerCell / GRID_CELLS)} din grid)`, `memory ≤ ${fmt(memPerCell * GRID_LIMIT * GRID_CELLS)} u`);
    }
    if (memNeed > m.capacity) {
      flag('M', 3, 'capacity', memTask.id, era.id, `capacitate în layout ${fmt(m.capacity)} u < cerere ${fmt(memNeed)} u (memorie nealimentată sau plafonată)`, 'alimentare mai mare pentru memorie sau cerere mai mică');
    }
  }

  // 5. Time per task with the plausible layout (one task at a time gets all useful compute)
  const est = new Map<string, number>();
  for (const t of tasks) {
    let sec = 0;
    for (const s of stagesOf(t)) {
      const rate = stageRate(usefulWith(m, s.memory) / FLOPS_PER_UNIT, s, TASK_TUNING);
      sec = rate > 0 ? sec + s.work / rate : Number.POSITIVE_INFINITY;
    }
    est.set(t.id, sec);
    if (!Number.isFinite(sec)) {
      flag('T', 1, 'stall', t.id, era.id, 'layout plauzibil nu poate progresa', 'mai mult calcul în eră');
      continue;
    }
    const dl = t.deadlineSec;
    if (dl !== null && sec > dl) {
      flag('T', sec > 1.5 * dl ? 1 : 2, 'late', t.id, era.id, `${fmt(sec)} s estimate vs termen ${fmt(dl)} s (×${fmt(sec / dl)})`, `termen ≥ ${fmt(sec * 1.2)} s`);
    }
    if (sec < 45) {
      flag('T', 3, 'fast', t.id, era.id, `${fmt(sec)} s estimate`, `work ≈ ${fmt(t.work * 90 / sec)} (pentru ~90 s)`);
    } else if (sec > 300) {
      flag('T', 2, 'slow', t.id, era.id, `${fmt(sec)} s estimate`, `work ≈ ${fmt(t.work * 200 / sec)} (pentru ~200 s)`);
    }
  }

  // 6. Money: layout cost + new research + minCash vs net income per minute
  const civil = tasks.filter((t) => isCivil(t) && Number.isFinite(est.get(t.id)!));
  const income = civil.length ? 60 * mean(civil.map((t) => t.pay / est.get(t.id)!)) : 0;
  const upkeep = plan.build.placed.reduce((s, p) => s + moduleById.get(p.defId)!.upkeepPerMin, 0);
  const layoutCost = plan.build.placed.reduce((s, p) => s + moduleById.get(p.defId)!.cost, 0);
  const net = income - upkeep;
  if (goal) {
    if (money.poolCum * POOL_SHARE < money.researchNew + money.minCash || money.budget <= 0) {
      flag('B', 2, 'pool', goal.eraId, era.id,
        `cercetare nouă ${fmt(money.researchNew)} + minCash ${fmt(money.minCash)} vs 85% din plata civilă cumulată ${fmt(money.poolCum * POOL_SHARE)}: buget hardware ${fmt(money.budget)}`,
        'plată mai mare sau cercetare și minCash mai mici');
    }
    const need = layoutCost + money.researchNew + money.minCash;
    const moneyMinutes = net > 0 ? need / net : Number.POSITIVE_INFINITY;
    const estMinutes = Math.max(moneyMinutes, money.researchMin);
    if (estMinutes > era.targetMinutes) {
      flag('B', estMinutes > 2 * era.targetMinutes ? 1 : 2, 'minutes-over', goal.eraId, era.id,
        `${fmt(need)} kr. (layout ${fmt(layoutCost)} + cercetare ${fmt(money.researchNew)} + minCash ${fmt(money.minCash)}) la ${fmt(net)} net/min = ${fmt(moneyMinutes)} min; cercetare ${fmt(money.researchMin)} min; țintă ${era.targetMinutes} min`,
        `venit ×${fmt(estMinutes / era.targetMinutes)} sau cost layout ≤ ${fmt(0.7 * era.targetMinutes * net)}`);
    } else if (estMinutes < 0.25 * era.targetMinutes) {
      flag('B', 3, 'minutes-under', goal.eraId, era.id, `${fmt(estMinutes)} min estimate vs țintă ${era.targetMinutes} min`, 'goal sau plată mai ambițioasă');
    }
  }

  records.push({ id: era.id, plan, budget: money.budget, memNeed, income, upkeep, layoutCost });
}

// ---------- oddities (check 7), global ----------

function oddities(): void {
  const roleSupplyMax = new Map<number, number>();
  for (const d of CONTENT.modules) {
    if (!isSupply(d)) continue;
    roleSupplyMax.set(d.chapter, Math.max(roleSupplyMax.get(d.chapter) ?? 0, d.stats.powerSupply!));
  }
  for (const d of CONTENT.modules) {
    const s = d.stats;
    const era = ERAS[idxOf(d.era)];
    const at = (sev: Sev, kind: string, num: string, sug: string) => flag('O', sev, kind, d.id, d.era, num, sug);
    if (!era) {
      at(1, 'era', 'eră necunoscută', 'corectează `era`');
      continue;
    }
    if (era.chapter !== d.chapter) at(2, 'era', `chapter ${d.chapter} în eră de capitol ${era.chapter}`, 'corectează `chapter`');
    if ((s.powerSupply ?? 0) > 0 && !hasSupplyRole(d)) {
      at(1, 'supply-role',
        `alimentează ${fmt(s.powerSupply!)} unități (${fmt(supplyW(d) / 1000)} MW) cu tags ${d.tags.join(',')}: rol de control, nu de centrală`,
        `powerSupply 0, sau ≤ ${fmt(roleSupplyMax.get(d.chapter) ?? 0)} dacă e centrală (maximul capitolului)`);
    }
    if (d.tags.includes('memory') && !((s.memory ?? 0) > 0)) at(2, 'tag', 'tag memory fără stat memory', 'adaugă memory sau scoate tag-ul');
    if (d.tags.includes('cooling') && !((s.cooling ?? 0) > 0)) at(2, 'tag', 'tag cooling fără stat cooling', 'adaugă cooling sau scoate tag-ul');
    if (d.tags.includes('compute') && !((s.compute ?? 0) > 0)) at(2, 'tag', 'tag compute fără stat compute', 'adaugă compute sau scoate tag-ul');
    if (d.tags.includes('power') && !((s.powerSupply ?? 0) > 0)) at(2, 'tag', 'tag power fără powerSupply', 'adaugă powerSupply sau scoate tag-ul');
    if (isCompute(d) && (s.powerDraw ?? 0) === 0) at(2, 'draw0', 'calcul fără consum de putere', 'adaugă powerDraw');
    if (isCooling(d) && (s.coolingRadius ?? 0) < 1) at(2, 'radius', 'răcire fără rază (coolingRadius < 1)', 'coolingRadius ≥ 1');
    if (s.reliability !== undefined && (s.reliability <= 0 || s.reliability > 1)) at(2, 'rel', `reliability ${s.reliability} în afara (0,1]`, 'reliability în (0,1]');
    if (isMemory(d) && (s.powerDraw ?? 0) === 0) at(3, 'draw0', 'memorie fără consum de putere', 'adaugă powerDraw');
  }
  // stat per cost against the median of its chapter (compute and memory)
  for (const key of ['compute', 'memory'] as const) {
    for (let ch = 0; ch <= 8; ch++) {
      const group = CONTENT.modules.filter((d) => d.chapter === ch && (d.stats[key] ?? 0) > 0 && d.cost > 0);
      if (group.length < 4) continue;
      const sorted = group.map((d) => d.stats[key]! / d.cost).sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)]!;
      for (const d of group) {
        const r = d.stats[key]! / d.cost / med;
        if (r > 4 || r < 0.25) {
          flag('O', 3, 'stat-cost', d.id, d.era, `${key}/cost ×${fmt(r)} față de mediana capitolului ${ch}`, `cost ≈ ${fmt(d.cost * r)} sau ${key} ≈ ${fmt(d.stats[key]! / r)}`);
        }
      }
    }
  }
  for (const t of CONTENT.tasks) {
    if (t.stages && t.stages.length > 0) {
      const sum = t.stages.reduce((s, x) => s + x.work, 0);
      if (sum !== t.work) flag('O', 2, 'task-work', t.id, t.eraRange.from, `work ${fmt(t.work)} ≠ suma etapelor ${fmt(sum)}`, `work = ${fmt(sum)}`);
      const maxStageMem = Math.max(...stagesOf(t).map((s) => s.memory));
      if (maxStageMem > 0 && t.memory > 0 && (maxStageMem > 10 * t.memory || t.memory > 10 * maxStageMem)) {
        flag('O', 2, 'task-mem', t.id, t.eraRange.from, `memory ${fmt(t.memory)} vs memorie de etapă ${fmt(maxStageMem)}`, `memory ≈ ${fmt(maxStageMem)}`);
      }
    }
    if (t.kind === 'experiment' && t.pay > 0) {
      flag('O', 3, 'exp-pay', t.id, t.eraRange.from, `experiment cu plată ${t.pay}`, 'pay 0, ca la celelalte experimente');
    }
  }
}

// ---------- report ----------

const KIND_NAME: Record<string, string> = {
  'no-supply': 'fără centrală', 'kit-cells': 'consum de modul peste 40% grid', 'plan-cells': 'alimentare layout peste 40% grid',
  undersupplied: 'layout sub-alimentat',
  'no-hold': 'căldură neținută de răcire', 'cool-cells': 'răcire peste 40% grid', 'layout-thermal': 'layout supraîncălzit',
  impossible: 'sub minCompute / memorie nu încape', trivial: 'minCompute trivial (>20×)',
  'bench-impossible': 'prag benchmark nedepășit', 'bench-trivial': 'prag benchmark trivial',
  cells: 'memorie peste 40% grid', capacity: 'memorie plafonată',
  stall: 'nu progresează', late: 'depășește termenul', fast: 'sub 45 s', slow: 'peste 300 s',
  pool: 'cercetare + minCash peste plata', 'minutes-over': 'peste ținta de minute', 'minutes-under': 'sub 25% din ținta de minute',
  'supply-role': 'centrală cu rol greșit', tag: 'tag fără stat', draw0: 'fără consum', radius: 'răcire fără rază', rel: 'reliability',
  era: 'eră/capitol', 'stat-cost': 'stat/cost atipic', 'task-work': 'work ≠ etape', 'task-mem': 'memorie ≠ etape', 'exp-pay': 'experiment plătit',
};

/** Groups flags by (category, kind, era): one report line per group, ids listed, worst example shown. */
function groupLines(list: Flag[]): string[] {
  const groups = new Map<string, Flag[]>();
  for (const f of list) {
    const key = `${f.cat}|${f.kind}|${f.era}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const out: string[] = [];
  for (const items of groups.values()) {
    const f = items[0]!;
    const ids = [...new Set(items.map((x) => x.id))];
    const shown = ids.slice(0, 6).map((x) => `\`${x}\``).join(', ');
    const more = ids.length > 6 ? ` (+${ids.length - 6})` : '';
    const name = `${CAT_NAME[f.cat]} — ${KIND_NAME[f.kind] ?? f.kind}`;
    out.push(`- **${name}** (${f.era}, ${ids.length}): ${shown}${more}. Exemplu: ${f.num}. Sugestie (estimare): ${f.sug}.`);
  }
  return out;
}

function report(seconds: number): string {
  const lines: string[] = [];
  const L = (s = '') => lines.push(s);
  const cellFor = (era: string, c: Cat): string => {
    const mine = flags.filter((f) => f.cat === c && f.era === era);
    if (mine.length === 0) return 'OK';
    const hasHigh = mine.some((f) => f.sev === 1);
    return `FLAG ${mine.length}${hasHigh ? ' !' : ''}`;
  };

  L('# Audit de echilibrare OVERCLOCK v2 (2026-12-21)');
  L();
  L(`Rulare: \`${RERUN}\` (rescrie acest fișier, ~${Math.max(1, Math.round(seconds))} s). Nu modifică date de joc.`);
  L('Toate cifrele de layout sunt **estimări**: layout-ul plauzibil vine din `tools/balance/layout.ts`, iar fizica e cea reală (`evaluateLayout`) cu cablare ideală.');
  L();
  L('## Ipoteze (ce ar putea inversa un marcaj)');
  L('- Eră = generație. Modulul e disponibil din `module.era` sau din cercetarea `unlockedBy`, luând mai târziul dintre ele. Efectele de cercetare (`modStat`) și obsolescența nu se aplică.');
  L('- Buget hardware al erei = 0,85 × plata civilă cumulată (sarcini oferite până în eră, servicii ×3) − cercetarea cumulată − minCash al erei (ca în `reachability.test.ts`). Layout-ul nu depășește bugetul. Dacă bugetul e mic, calculul și timpul ies mai slab.');
  L('- Layout plauzibil: cel mai dens modul pe fiecare rol. Memorie pentru cea mai mare sarcină (max 30% grid și 40% buget); răcire până la factor termic ≥ 0,98 (max 25% grid); calcul și alimentare cu FLOPS utili maximi în 160 celule și în buget.');
  L('- Fizică: profil balanced, load 1, 180 s simulate, pas 0,5 s. Cablare ideală (o singură centrală, distanță Manhattan până la memorie): porturile și cablurile jocului nu sunt verificate, deci layout-ul real e mai slab.');
  L('- Sarcina rulează singură și primește tot calculul util. Timpul e suma `work / stageRate` pe etape, ca în `src/sim/systems/tasks/compute.ts`. Două sarcini în paralel alungesc timpul, dar nu schimbă banii pe minut.');
  L('- Venit = 60 × media (plată / timp) pe sarcinile civile ale erei. Net = venit − upkeep al layout-ului. Bani = cost layout (construit de la zero) + cercetarea nouă + minCash, împărțit la net. Minute = max(bani/net, cercetare secvențială).');
  L('- Centrală = modul cu powerSupply și rol power, facility sau generation. Un modul cu powerSupply în alt rol e o ciudățenie și nu intră în layout.');
  L();

  L('## Sumar: era × cele 6 verificări');
  L();
  L('| Eră | Putere | Căldură | Calcul | Memorie | Timp | Bani |');
  L('|---|---|---|---|---|---|---|');
  for (const era of ERAS) L(`| ${era.id} | ${CAT_ORDER.filter((c) => c !== 'O').map((c) => cellFor(era.id, c)).join(' | ')} |`);
  L();
  L('`!` = cel puțin un marcaj de severitate ridicată. Ciudățeniile (verificarea 7) sunt listate separat.');
  L();

  L('## Numărul de marcaje');
  L();
  L('| Categorie | ridicată | medie | scăzută | total |');
  L('|---|---|---|---|---|');
  for (const c of CAT_ORDER) {
    const n = [1, 2, 3].map((sv) => flags.filter((f) => f.cat === c && f.sev === sv).length);
    L(`| ${CAT_NAME[c]} | ${n[0]} | ${n[1]} | ${n[2]} | ${n[0]! + n[1]! + n[2]!} |`);
  }
  L();

  L('## Marcaje, după severitate');
  L('Liniile sunt grupate pe categorie, tip și eră. Id-urile sunt cele din conținut; cifrele sunt estimări.');
  for (const sv of [1, 2, 3] as Sev[]) {
    const list = flags.filter((f) => f.sev === sv && f.cat !== 'O');
    L();
    L(`### Severitate ${SEV_NAME[sv]} (${list.length} marcaje)`);
    L();
    const lines2 = groupLines(list).sort((a, b) => a.localeCompare(b));
    if (lines2.length === 0) L('(niciunul)');
    for (const x of lines2) L(x);
  }
  L();

  L('## Ciudățenii (verificarea 7)');
  L();
  const odd = flags.filter((f) => f.cat === 'O');
  if (odd.length === 0) L('(niciuna)');
  for (const x of groupLines(odd)) L(x);
  L();

  L('## Limitări');
  L('- Cablarea ideală: porturile și cablurile nu sunt verificate. Marcajele de calcul, timp și alimentare sunt plafoane superioare pentru layout-ul real.');
  L('- Bugetul (85% din plata civilă) și sarcina solitară sunt ipoteze. Schimbarea lor mută multe marcaje de calcul și de timp.');
  L('- Layout-ul greedy nu e optim. Unele marcaje de calcul sau căldură pot dispărea cu un layout mai bun.');
  return lines.join('\n') + '\n';
}

// ---------- main ----------

function main(): void {
  const t0 = Date.now();
  oddities();
  const money = moneyPass();
  ERAS.forEach((_, i) => checkEra(i, money[i]!));
  const seconds = (Date.now() - t0) / 1000;
  const text = report(seconds);
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, text, 'utf8');
  console.log(`audit: ${flags.length} marcaje, ${text.split('\n').length} linii, ${seconds.toFixed(1)} s -> ${REPORT}`);
  for (const c of CAT_ORDER) console.log(`  ${CAT_NAME[c]}: ${flags.filter((f) => f.cat === c).length}`);
  if (process.argv.includes('--debug')) {
    records.forEach((r, i) => {
      const p = r.plan;
      console.log([
        r.id.padEnd(9),
        `bud=${fmt(r.budget)}`,
        `cost=${fmt(r.layoutCost)}`,
        `C=${p.build.counts.nC}(${p.kit.C?.id ?? '-'})`,
        `M=${p.build.counts.nM}`,
        `K=${p.build.counts.nK}`,
        `S=${p.build.counts.nS}`,
        `useful=${fmt(p.m.contrib / 400)}u`,
        `pf=${fmt(p.m.pf)}`,
        `th=${fmt(p.m.thermal)}`,
        `mem=${fmt(r.memNeed)}/${fmt(p.m.capacity)}`,
        `inc=${fmt(r.income)}`,
        `up=${fmt(r.upkeep)}`,
        `tgt=${ERAS[i]!.targetMinutes}`,
      ].join(' '));
    });
  }
}

main();
