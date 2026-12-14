// ESLint flat-config fragment for ADR-0035: type-aware rules on money and state code only.
// Biome does formatting, import order, general lint and naming; this file does none of that.
// Usage: spread the default export of this file into the array exported by the root eslint.config.mjs.
// Requires: eslint, typescript-eslint. Written from documentation; T0-010 runs it against failing fixtures and fixes the globs.
import tseslint from 'typescript-eslint';

export const strictZone = [
  'packages/domain-et/**/*.ts',
  'packages/fiscal/**/*.ts',
  'packages/db/**/*.ts',
  'apps/server/src/modules/{ledger,payments,stored-value,checkout,orders,inventory,invoicing,pricing,returns}/**/*.ts',
  'apps/server/src/**/{outbox,queues,workers}/**/*.ts',
];
const ignored = ['**/generated/**', '**/*.gen.ts', '**/migrations/**'];

export default [
  ...tseslint.configs.strictTypeChecked.map((config) => ({ ...config, files: strictZone, ignores: ignored })),
  {
    files: strictZone,
    ignores: ignored,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // `void promise` is not an escape in this zone: handle it, await it, or hand it to the queue.
      '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: false }],
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
    },
  },
];
