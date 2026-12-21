import { expect, it } from 'vitest';
import { SIM_VERSION } from './version';

it('starts the simulation schema at version 1', () => {
  expect(SIM_VERSION).toBe(1);
});
