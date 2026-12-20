// The one Vitest config (ADR-0032 Decision 1): every package and app is a project, and coverage, which Vitest reads only
// from this root config when projects are used, takes its floors from tools/test/coverage-thresholds.mjs.
import { defineConfig } from 'vitest/config';
import { coverageThresholds } from './tools/test/coverage-thresholds.mjs';

export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
    coverage: {
      provider: 'v8',
      // the floors are read from the run's output; an HTML report would put JavaScript in the tree that ESLint lints
      reporter: ['text'],
      // every source file counts, including one no test imports
      include: ['packages/*/src/**/*.{ts,tsx}', 'apps/*/src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.test-d.{ts,tsx}', '**/generated/**', '**/*.gen.ts', '**/migrations/**'],
      thresholds: coverageThresholds,
    },
  },
});
