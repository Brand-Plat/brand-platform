import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const storefront = path.resolve(import.meta.dirname, '../../apps/storefront');
const { scripts } = JSON.parse(readFileSync(path.join(storefront, 'package.json'), 'utf8'));
const { NEXT_TELEMETRY_DISABLED: _, ...env } = process.env;

for (const name of ['dev', 'build', 'start']) {
  test(`the storefront's ${name} script sends no usage data to the makers of Next.js`, () => {
    const status = scripts[name].replace(new RegExp(` ${name}\\b.*$`), ' telemetry status');

    const answer = execSync(`pnpm exec ${status}`, { cwd: storefront, env, encoding: 'utf8' });

    assert.match(answer, /Status: .*Disabled/);
  });
}
