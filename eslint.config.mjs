// ESLint runs only the type-aware rules of ADR-0031 on the strict zone; Biome does everything else.
import { strict } from './tools/lint/eslint.strict.mjs';

// .next is the storefront's build output (docs/product/tasks/T0-017.yaml)
export default [{ ignores: ['**/.next/**'] }, ...strict(import.meta.dirname)];
