import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { type Operation, operations } from '@repo/contracts';

const paged = (o: Operation) => 'cursor' in ((o.query as { shape?: object } | undefined)?.shape ?? {});
const rows = Object.values(operations as unknown as Record<string, Operation>).map(
  (o) => `  ${o.id}: ['${o.method}', '${o.path}', ${o.idempotencyKey}, ${paged(o)}],`,
);
const text = `// Made by pnpm generate from packages/contracts. Don't edit.\nexport const ROUTES = {\n${rows.join('\n')}\n} as const satisfies Record<string, readonly [method: string, path: string, idempotencyKey: boolean, paged: boolean]>\n`;
writeFileSync(path.join(import.meta.dirname, '../src/routes.ts'), text);
console.log(`${rows.length} routes`);
