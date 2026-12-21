// The engine model (tools/factory/models/engine.tla.ts) has the blueprint's edges, so what TLA-ts proves about the
// model is about the factory as configured (factory/DECISIONS.md FD-004).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { compileBlueprint } from '../../tools/factory/runtime/engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const model = readFileSync(path.join(ROOT, 'tools/factory/models/engine.tla.ts'), 'utf8');
const blueprint = compileBlueprint(parse(readFileSync(path.join(ROOT, 'factory/factory.yaml'), 'utf8')));
const literal = (name) => new RegExp(`const ${name}[^=]*= (\\{[\\s\\S]*?\\n\\}|\\[[^\\]]*\\]|\\d+);`).exec(model)?.[1];
// the literals are plain data: quoted keys and strings, commas and braces
const data = (text) => JSON.parse(text.replace(/([{,]\s*)([a-z][\w-]*)\s*:/g, '$1"$2":').replace(/,(\s*[}\]])/g, '$1'));

describe('engine model', () => {
  it('has the blueprint\'s edges, start and loop limit', () => {
    const edges = Object.fromEntries(Object.values(blueprint.stages).map((s) => [s.name, Object.fromEntries(s.edges.map((e) => [e.outcome, e.to]))]));
    assert.deepEqual(data(literal('EDGES')), edges);
    assert.equal(Number(literal('LOOP_LIMIT')), blueprint.loopLimit);
    assert.match(model, new RegExp(`let stage: Stage = "${blueprint.start}";`));
  });

  it('marks the blueprint\'s deterministic stages as deterministic', () => {
    const deterministic = Object.values(blueprint.stages).filter((s) => s.deterministic).map((s) => s.name);
    assert.deepEqual(data(literal('DETERMINISTIC')).sort(), deterministic.sort());
  });
});
