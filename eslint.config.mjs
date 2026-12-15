// ESLint runs only the type-aware rules of ADR-0031 on the strict zone; Biome does everything else.
import { strict } from './tools/lint/eslint.strict.mjs';

export default strict(import.meta.dirname);
