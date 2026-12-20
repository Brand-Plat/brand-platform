// Writes arm A's OpenAPI 3.1 document: `node dist/openapi.js <out.json>` (spike only; `pnpm generate:openapi` is T0-022).
import { writeFileSync } from 'node:fs';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { productionOrderDesk } from '@repo/s001-sample';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { createApp } from './app.module.js';

const out = process.argv[2];
if (!out) throw new Error('usage: node dist/openapi.js <out.json>');
const app = await createApp({ desk: productionOrderDesk(), logger: false });
const config = new DocumentBuilder()
  .setOpenAPIVersion('3.1.0')
  .setTitle('S-001 sample module (arm A)')
  .setVersion('0.0.0')
  .build();
const document = cleanupOpenApiDoc(SwaggerModule.createDocument(app, config), { version: '3.1' });
writeFileSync(out, `${JSON.stringify(document, null, 2)}\n`);
await app.close();
