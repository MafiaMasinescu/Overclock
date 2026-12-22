import { useState } from 'react';
import type { FormEvent } from 'react';
import { t } from '../i18n';
import type { MessageKey } from '../i18n';
import { ro } from '../i18n/ro';
import { downloadText, readFileAsText } from '../persistence/browser';
import type { Command } from '../sim';
import { playerEraId } from '../sim/systems/campaign';
import { readDevState } from '../sim/systems/dev';
import { isValidInEra } from '../sim/systems/tasks/offers';
import { useGame } from '../ui/session';
import type { Session } from '../ui/session';
import { Readout } from './Readout';
import './dev.css';

const SPEEDS = [1, 10, 100] as const;
const TOGGLES = ['infiniteMoney', 'freezeHeat', 'disableBreakdowns'] as const;
const RESOURCES = [['cash', 1_000_000], ['researchData', 1_000], ['reputation', 10]] as const;

export function DevPanel({ session }: { session: Session }) {
  const { state, dispatch } = useGame(session);
  const { chapters, eras, events } = session.content;
  const eraId = playerEraId(state);
  const [target, setTarget] = useState(eraId);
  const [pickedEvent, setPickedEvent] = useState('');
  const [error, setError] = useState<string>();

  const eraIndex = new Map(eras.map((era, index) => [era.id, index]));
  const eraEvents = events.filter((event) => isValidInEra(event, eraId, eraIndex));
  const eventId = eraEvents.some(({ id }) => id === pickedEvent) ? pickedEvent : eraEvents[0]?.id;
  const flags = readDevState(state);

  /** Dev commands need a dev save, so the first one used marks it. Opening the panel alone does not. */
  function dev(cmd: Command): void {
    if (!state.flags.dev) dispatch({ type: 'dev/enable' });
    const result = dispatch(cmd);
    if (result.ok) setError(undefined);
    else setError(Object.hasOwn(ro, result.error) ? t(result.error as MessageKey) : result.error);
  }

  function setSpeed(speed: number): void {
    dispatch({ type: 'setPaused', paused: false });
    dev({ type: 'dev/setSpeed', speed });
  }

  function addResources(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amounts = Object.fromEntries(RESOURCES.map(([key]) => [key, Number(form.get(key))]));
    dev({ type: 'dev/addResources', ...amounts });
  }

  function newGame(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    session.newGame(Number(new FormData(event.currentTarget).get('seed')));
    setError(undefined);
  }

  async function importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return;
    const read = await readFileAsText(file);
    const refused = read.ok ? session.importGame(read.text) : read.error;
    setError(refused && t('dev.importError', { error: refused }));
    // Lets the same file be picked again.
    input.value = '';
  }

  return (
    <aside className="dev-panel" aria-label={t('dev.title')}>
      <div>
        <h2>{t('dev.title')}</h2>
        {error && <p role="alert" className="dev-error">{error}</p>}

        <div className="dev-row">
          <label>
            {t('dev.generation')}
            <select value={target} onChange={(event) => setTarget(event.target.value)}>
              {chapters.filter((chapter) => chapter.generations.length > 0).map((chapter) => (
                <optgroup key={chapter.id} label={t(chapter.nameKey as MessageKey)}>
                  {eras.filter((era) => era.chapter === chapter.index).map((era) => (
                    <option key={era.id} value={era.id}>
                      {era.id === eraId ? '● ' : ''}{era.id} · {t(era.nameKey as MessageKey)}
                      {era.id === eraId ? ` (${t('dev.current')})` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => dev({ type: 'dev/jumpToEra', eraId: target })}>{t('dev.jump')}</button>
        </div>

        <fieldset className="dev-row">
          <legend>{t('dev.speed')}</legend>
          <button type="button" aria-pressed={state.paused} onClick={() => dispatch({ type: 'setPaused', paused: true })}>
            {t('dev.pause')}
          </button>
          {SPEEDS.map((speed) => (
            <button key={speed} type="button" aria-pressed={!state.paused && state.speed === speed} onClick={() => setSpeed(speed)}>
              {speed}×
            </button>
          ))}
        </fieldset>

        <form className="dev-row" onSubmit={addResources}>
          {RESOURCES.map(([key, amount]) => (
            <label key={key}>
              {t(`dev.${key}`)}
              <input type="number" name={key} defaultValue={amount} step="any" />
            </label>
          ))}
          <button type="submit">{t('dev.add')}</button>
        </form>

        <div className="dev-row">
          <button type="button" onClick={() => dev({ type: 'dev/completeResearch', id: 'all' })}>{t('dev.completeResearch')}</button>
          <button type="button" onClick={() => dev({ type: 'dev/skipPrologue' })}>{t('dev.skipPrologue')}</button>
        </div>

        <div className="dev-row">
          <label>
            {t('dev.event')}
            <select value={eventId ?? ''} onChange={(event) => setPickedEvent(event.target.value)}>
              {eraEvents.map((event) => <option key={event.id} value={event.id}>{t(event.nameKey as MessageKey)}</option>)}
            </select>
          </label>
          <button type="button" disabled={!eventId} onClick={() => eventId && dev({ type: 'dev/triggerEvent', id: eventId })}>
            {t('dev.trigger')}
          </button>
        </div>

        <div className="dev-row">
          {TOGGLES.map((key) => (
            <label key={key} className="dev-check">
              <input type="checkbox" checked={flags?.[key] ?? false}
                onChange={(event) => dev({ type: `dev/${key}`, enabled: event.target.checked })} />
              {t(`dev.${key}`)}
            </label>
          ))}
        </div>

        <form className="dev-row" onSubmit={newGame}>
          <label>
            {t('dev.seed')}
            <input type="number" name="seed" defaultValue={1} />
          </label>
          <button type="submit">{t('dev.newGame')}</button>
        </form>

        <div className="dev-row">
          <button type="button" onClick={() => downloadText('overclock-save.json', session.exportGame())}>{t('dev.export')}</button>
          <label>
            {t('dev.import')}
            <input type="file" accept=".json,application/json" onChange={(event) => void importFile(event.target)} />
          </label>
        </div>
      </div>

      <Readout session={session} />
    </aside>
  );
}
