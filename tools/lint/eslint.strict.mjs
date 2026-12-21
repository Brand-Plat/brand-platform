// ESLint flat config for ADR-0031: type-aware rules on money and state code only.
// Biome does formatting, import order, general lint and naming; this file does none of that.
// Usage: export default strict(import.meta.dirname) from the eslint.config.mjs at the root it lints.
import tseslint from 'typescript-eslint';

export const strictZone = [
  'packages/domain-et/**/*.ts',
  'packages/fiscal/**/*.ts',
  'packages/db/**/*.ts',
  'apps/server/src/modules/{ledger,payments,stored-value,checkout,orders,inventory,invoicing,pricing,returns}/**/*.ts',
  'apps/server/src/**/{outbox,queues,workers}/**/*.ts',
];
const generated = ['**/generated/**', '**/*.gen.ts', '**/migrations/**'];
const notWorkspace = ['tools/**', 'tests/**', '.claude/**', '.codex/**', '.agents/**', 'docs/**'];

export function strict(rootDir) {
  return [
    { ignores: notWorkspace },
    ...tseslint.configs.strictTypeChecked.map((config) => ({ ...config, files: strictZone, ignores: generated })),
    {
      files: strictZone,
      ignores: generated,
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: rootDir } },
      linterOptions: { reportUnusedDisableDirectives: 'error' },
      rules: {
        '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: false }],
        '@typescript-eslint/no-misused-promises': 'error',
        '@typescript-eslint/await-thenable': 'error',
        '@typescript-eslint/switch-exhaustiveness-check': 'error',
        '@typescript-eslint/no-unnecessary-condition': 'error',
      },
    },
  ];
}
