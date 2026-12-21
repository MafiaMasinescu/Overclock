import type { SimContext } from './systems';
export { assertJson as assertJsonState } from './json';

export const testContent: SimContext['content'] = {
  modules: [],
  tasks: [],
  research: [],
  benchmarks: [],
  eras: [
    { id: 'e1', chapter: 0, startYear: 1946, endYear: 1950, daysPerSecond: 73 },
    { id: 'e2', chapter: 1, startYear: 1951, endYear: 1960, daysPerSecond: 36.5 },
  ],
};
