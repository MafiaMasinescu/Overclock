import type { ReactNode } from 'react';
import type { GenerationGoalDef } from '../content/schema';
import { formatDate, formatFlops, formatMoney, formatNumber, formatPower, formatTemp, t } from '../i18n';
import type { MessageKey } from '../i18n';
import type { GameState } from '../sim';
import type { BenchmarkState } from '../sim/systems/benchmark';
import { playerEraId } from '../sim/systems/campaign';
import { netLiquidity } from '../sim/systems/economy';
import type { HardwareState } from '../sim/systems/hardware';
import { readResearchState } from '../sim/systems/research';
import { readTaskState, taskProgress } from '../sim/systems/tasks';
import { useGame } from '../ui/session';
import type { Session } from '../ui/session';

const whole = (value: number) => formatNumber(value, { maximumFractionDigits: 0 });

/** The goal of a generation, item by item. Mirrors what the campaign system checks before it offers the transition. */
function checklist(state: GameState, goal: GenerationGoalDef, content: Session['content']): [label: string, done: boolean][] {
  const researched = readResearchState(state).completed;
  const certified = (state.systems.benchmark as BenchmarkState | undefined)?.certified ?? [];
  const completed = readTaskState(state)?.completed ?? [];
  const research = (id: string) => t(content.research.find((def) => def.id === id)!.nameKey as MessageKey);
  const benchmarks = new Set([...(goal.certifications ?? []), ...(goal.benchmarks ?? []).map(({ id }) => id)]);

  const items: [string, boolean][] = [];
  for (const id of goal.research ?? []) items.push([research(id), researched.includes(id)]);
  if (goal.anyResearch) {
    items.push([goal.anyResearch.map(research).join(' / '), goal.anyResearch.some((id) => researched.includes(id))]);
  }
  for (const id of benchmarks) items.push([id, certified.includes(id)]);
  for (const tag of goal.completedTaskTags ?? []) {
    items.push([tag, completed.some((id) => content.tasks.find((def) => def.id === id)?.tags.includes(tag))]);
  }
  if (goal.minCash !== undefined) {
    items.push([`${t('dev.cash')} ≥ ${formatMoney(goal.minCash)}`, netLiquidity(state) >= goal.minCash]);
  }
  if (goal.minReputation !== undefined) {
    items.push([`${t('dev.reputation')} ≥ ${whole(goal.minReputation)}`, state.resources.reputation >= goal.minReputation]);
  }
  return items;
}

export function Readout({ session }: { session: Session }) {
  const { state } = useGame(session);
  const { content } = session;
  const eraId = playerEraId(state);
  const era = content.eras.find(({ id }) => id === eraId)!;
  const goal = content.goals?.find((def) => def.eraId === eraId);
  const metrics = (state.systems.hardware as HardwareState | undefined)?.metrics;
  const tasks = readTaskState(state)?.active ?? [];

  const rows: [label: MessageKey, value: ReactNode][] = [
    ['dev.date', formatDate(state.calendar.year, state.calendar.dayOfYear)],
    ['dev.generation', `${era.id} · ${t(era.nameKey as MessageKey)}`],
    ['dev.cash', formatMoney(state.resources.cash)],
    ['dev.researchData', whole(state.resources.researchData)],
    ['dev.reputation', formatNumber(state.resources.reputation, { maximumFractionDigits: 1 })],
    ['dev.flops', formatFlops(metrics?.usefulFlops ?? 0)],
    ['dev.power', `${formatPower(metrics?.powerDemandW ?? 0)} / ${formatPower(metrics?.powerSupplyW ?? 0)}`],
    ['dev.temperature', metrics ? formatTemp(metrics.maxTempC) : '—'],
  ];

  return (
    <div>
      <h2>{t('dev.state')}</h2>
      <table>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{t(label)}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>{t('dev.tasks')}</h3>
      {tasks.length === 0 ? <p>—</p> : (
        <ul>
          {tasks.map(({ taskId }) => (
            <li key={taskId}>
              {t(content.tasks.find((def) => def.id === taskId)!.nameKey as MessageKey)}: {whole(taskProgress(state, taskId) * 100)}%
            </li>
          ))}
        </ul>
      )}

      <h3>{t('dev.goal')}</h3>
      {goal && (
        <>
          <p>{t(goal.nameKey as MessageKey)}</p>
          <ul className="dev-goal">
            {checklist(state, goal, content).map(([label, done]) => (
              <li key={label}>{done ? '✓' : '○'} {label}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
