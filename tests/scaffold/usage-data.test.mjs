import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const storefront = path.resolve(import.meta.dirname, '../../apps/storefront');
const { scripts } = JSON.parse(readFileSync(path.join(storefront, 'package.json'), 'utf8'));
const { NEXT_TELEMETRY_DISABLED: _, ...inherited } = process.env;

for (const name of ['dev', 'build', 'start']) {
  test(`the storefront's ${name} script sends no usage data to the makers of Next.js`, (t) => {
    const home = mkdtempSync(path.join(tmpdir(), 'usage-data-'));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const noSavedChoice = { HOME: home, XDG_CONFIG_HOME: home, APPDATA: home, LOCALAPPDATA: home };
    const [launcher, options] = scripts[name].split(new RegExp(` ${name}\\b`));
    assert.notEqual(options, undefined, `the ${name} script must run "next ${name}": ${scripts[name]}`);

    const answer = execSync(`${launcher} telemetry status`, {
      cwd: storefront,
      env: { ...inherited, ...noSavedChoice },
      encoding: 'utf8',
    });

    assert.match(answer, /Status: .*Disabled/);
  });
}
