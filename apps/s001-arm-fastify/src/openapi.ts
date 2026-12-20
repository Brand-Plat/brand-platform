// Writes arm B's OpenAPI 3.1 document: `node dist/openapi.js <out.json>` (spike only; `pnpm generate:openapi` is T0-022).
import { writeFileSync } from 'node:fs';
import { productionOrderDesk } from '@repo/s001-sample';
import { buildApp } from './app.js';

const out = process.argv[2];
if (!out) throw new Error('usage: node dist/openapi.js <out.json>');
const app = await buildApp({ desk: productionOrderDesk(), logger: false });
writeFileSync(out, `${JSON.stringify(app.swagger(), null, 2)}\n`);
await app.close();
