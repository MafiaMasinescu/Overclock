import { expect, it } from 'vitest';
import { CH7_ENCYCLOPEDIA, CONTENT, EPILOG_ENCYCLOPEDIA, REQUIRED_KEYS, loadContent, validateContent } from '..';
import { ro } from '../../i18n/ro';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';
import { CH7_MODULES } from './modules';

const isCh7 = ({ id }: { id: string }) => id.startsWith('ch7-');

it('registers Chapter 7 and Epilog data and Romanian translations', () => {
  expect(validateContent(CONTENT)).toEqual([]);
  expect(CONTENT.modules.filter(isCh7)).toHaveLength(18);
  expect(CONTENT.tasks.filter(isCh7)).toHaveLength(20);
  expect(CONTENT.tasks.filter(({ eraRange }) => eraRange.from === 'epilog')).toHaveLength(1);
  expect(CONTENT.research.filter(isCh7)).toHaveLength(26);
  expect(CONTENT.events.filter(isCh7)).toHaveLength(9);
  expect(CONTENT.goals?.map(({ eraId }) => eraId).slice(-5)).toEqual([
    'ch7-g1', 'ch7-g2', 'ch7-g3', 'ch7-g4', 'epilog',
  ]);
  expect(CONTENT.metaUpgrades).toHaveLength(14);
  expect(CONTENT.challenges).toHaveLength(5);
  expect(CH7_ENCYCLOPEDIA).toHaveLength(23);
  expect(EPILOG_ENCYCLOPEDIA).toHaveLength(3);

  const keys = [
    ...REQUIRED_KEYS,
    ...[...CH7_ENCYCLOPEDIA, ...EPILOG_ENCYCLOPEDIA].flatMap(({ titleKey, tooltipKey, bodyKey }) => [
      titleKey, tooltipKey, bodyKey,
    ]),
  ];
  for (const key of keys) {
    expect(ro[key as keyof typeof ro], key).toBeTruthy();
  }
});

it('rejects invalid meta-upgrade costs and duplicate challenge ids', () => {
  const upgrade = CONTENT.metaUpgrades![0]!;
  const challenge = CONTENT.challenges![0]!;
  expect(validateContent({
    ...CONTENT,
    metaUpgrades: [{ ...upgrade, costInsights: 0 }],
    challenges: [challenge, challenge],
  })).toEqual(expect.arrayContaining([
    `meta-upgrade ${upgrade.id}: costInsights must be a positive integer`,
    `duplicate challenge id: ${challenge.id}`,
  ]));
});

it('preserves task and hardware units, cryogenic temperatures and quantum ports', () => {
  const qpu = CH7_MODULES.find(({ id }) => id === 'ch7-superconducting-qpu')!;
  expect(qpu).toMatchObject({
    operatingTempK: 0.015,
    ports: { quantum: ['n', 'e', 's', 'w'] },
    stats: { compute: 5_000_000, powerDraw: 1_100, heat: 420 },
  });
  const molecule = CONTENT.tasks.find(({ id }) => id === 'ch7-civ-molecule')!;
  const materials = CONTENT.tasks.find(({ id }) => id === 'ch7-mil-materials')!;
  expect(molecule).toMatchObject({
    work: 270_000_000_000,
    minCompute: 40_000_000,
    memory: 1_073_741_824,
  });
  expect(materials.stages).toEqual(molecule.stages);
  expect(materials.grantsEvidence).toEqual(molecule.grantsEvidence);
});

it('draws Chapter 7 offers after a dev jump and replaces them with the Landauer suite in the Epilog', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch7-g1' })).toEqual({ ok: true });
  game.advance(100);

  expect(game.getState().calendar.eraId).toBe('ch7-g1');
  const offers = readTaskState(game.getState())?.offers ?? [];
  expect(offers.length).toBeGreaterThan(0);
  const eligible = CONTENT.tasks.filter(({ eraRange }) => eraRange.from === 'ch7-g1').map(({ id }) => id);
  for (const { taskId } of offers) expect(eligible).toContain(taskId);

  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'epilog' })).toEqual({ ok: true });
  game.advance(100);
  expect(game.getState().calendar.eraId).toBe('epilog');
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toEqual(['ch8-landauer-suite']);
});
