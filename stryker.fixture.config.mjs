// StrykerJS config for the fixture proof of ADR-0032 Decision 6 (tests/test-stack/stryker.test.mjs, run by
// `pnpm test:stryker-fixture`). It runs the root vitest.config.mjs through the Vitest runner. The real mutation job,
// with its zone, incremental mode and break threshold, is T0-074.
export default {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: 'vitest.config.mjs' },
  mutate: ['packages/*/src/**/*.ts', '!packages/*/src/**/*.test.ts'],
  reporters: ['json', 'clear-text'],
  incremental: false,
};
