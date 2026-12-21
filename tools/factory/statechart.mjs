#!/usr/bin/env node
// The factory's stages and transitions as a state diagram generated from factory/factory.yaml, so a change to the flow
// is reviewed as a picture of the flow and not only as YAML (factory/DECISIONS.md FD-009).
//   node tools/factory/statechart.mjs           fail when docs/process/factory-statechart.md differs from the blueprint
//   node tools/factory/statechart.mjs --write   regenerate it
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';

export const CHART = 'docs/process/factory-statechart.md';

const edges = (to) => (typeof to === 'string' ? [{ stage: to }] : (to ?? []));
const node = (name) => (name === 'end' ? '[*]' : name.replace(/-/g, '_'));
const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** The Markdown page for a parsed factory.yaml: a Mermaid state diagram, then every edge with the rule that takes it. */
export function statechart(factory) {
  const { start, stages } = factory.blueprint;
  const gated = (s) => Object.keys(s.gates ?? {});
  const diagram = ['stateDiagram-v2'];
  for (const [name, s] of Object.entries(stages)) diagram.push(`  state "${name}${gated(s).length ? ' (founder gate)' : ''}" as ${node(name)}`);
  diagram.push(`  [*] --> ${node(edges(start.to)[0].stage)}`);
  const rows = [];
  for (const [name, s] of Object.entries(stages)) {
    for (const e of edges(s.to)) {
      const outcome = e['x-local']?.outcome;
      diagram.push(`  ${node(name)} --> ${node(e.stage)}${outcome ? ` : ${outcome}` : ''}`);
      rows.push(`| ${name} | ${outcome ?? ''} | ${e.stage} | ${cell(e.when)} |`);
    }
  }
  const gates = Object.entries(stages).flatMap(([name, s]) => gated(s).map((g) => `| ${name} | ${g} | ${cell(s.gates[g].when)} |`));
  return [
    '# Factory state chart',
    '',
    'Generated from [factory.yaml](../../factory/factory.yaml) by `node tools/factory/statechart.mjs --write`; do not edit it by hand. G-079 fails when it differs from the blueprint, so a change to the flow shows here as a change to the picture (factory/DECISIONS.md FD-009).',
    '',
    `A run starts at \`${edges(start.to)[0].stage}\`. A return to implement counts against \`loopLimit\` (${factory['x-local']?.loopLimit ?? 'unset'}).`,
    '',
    '```mermaid',
    ...diagram,
    '```',
    '',
    '## Edges',
    '',
    '| From | Outcome | To | When |',
    '|---|---|---|---|',
    ...rows,
    '',
    '## Founder gates',
    '',
    '| Stage | Gate | Opens when |',
    '|---|---|---|',
    ...gates,
    '',
  ].join('\n');
}

function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const page = statechart(parse(readFileSync(path.join(root, 'factory/factory.yaml'), 'utf8')));
  if (argv.includes('--write')) {
    writeFileSync(path.join(root, CHART), page);
    console.log(`wrote ${CHART}`);
    return 0;
  }
  let current = '';
  try {
    current = readFileSync(path.join(root, CHART), 'utf8').replace(/\r\n/g, '\n');
  } catch {}
  if (current === page) {
    console.log('factory state chart OK');
    return 0;
  }
  console.error(`${CHART} differs from factory/factory.yaml; run node tools/factory/statechart.mjs --write and review the diagram's diff (FD-009)`);
  return 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) process.exit(main(process.argv.slice(2)));
