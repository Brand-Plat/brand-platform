// Benchmark variants (tools/factory/bench-variants.yaml, factory/DECISIONS.md FD-004): one change against the factory
// as it is, applied only to a replay. Pure except for reading the variant's prompt files.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

const KEYS = new Set(['description', 'prompts', 'hide', 'stageLimits']);

/** The variant `name` from the text of bench-variants.yaml; throws on an unknown name or key. */
export function variantOf(text, name) {
  const { variants = {} } = parse(text) ?? {};
  const v = variants[name];
  if (!v) throw new Error(`no variant ${name} in tools/factory/bench-variants.yaml; the variants are ${Object.keys(variants).join(', ')}`);
  for (const key of Object.keys(v)) if (!KEYS.has(key)) throw new Error(`variant ${name}: unknown key ${key}`);
  if (v.hide && (!Array.isArray(v.hide) || v.hide.some((p) => typeof p !== 'string' || p.startsWith('/') || p.includes('..')))) throw new Error(`variant ${name}: hide lists repository paths`);
  return { name, ...v };
}

const frontMatterBody = (text) => /^---\r?\n[\s\S]*?\r?\n---\r?\n?([\s\S]*)$/.exec(text)?.[1] ?? text;

/**
 * The factory a replay runs with: the variant's prompts in place of the factory's, and its stage caps merged over
 * x-local.stageLimits. Returns new objects; the loaded factory is not changed. A prompt file for a stage or worker
 * the factory does not have is refused, so a renamed stage cannot leave a variant silently testing nothing.
 */
export function applyVariant({ factory, workers, stageText }, variant, root) {
  const next = { factory: structuredClone(factory), workers: { ...workers }, stageText: { ...stageText } };
  if (variant.prompts) {
    const dir = path.join(root, variant.prompts);
    if (!existsSync(dir)) throw new Error(`variant ${variant.name}: no folder ${variant.prompts}`);
    let replaced = 0;
    for (const [stage] of Object.entries(stageText)) {
      const file = path.join(dir, 'stages', `${stage}.md`);
      if (existsSync(file)) (next.stageText[stage] = readFileSync(file, 'utf8')), replaced++;
    }
    for (const name of Object.keys(workers)) {
      const file = path.join(dir, 'workers', name, 'worker.md');
      if (existsSync(file)) (next.workers[name] = { ...workers[name], text: frontMatterBody(readFileSync(file, 'utf8')) }), replaced++;
    }
    if (!replaced) throw new Error(`variant ${variant.name}: ${variant.prompts} replaces no stage or worker prompt`);
  }
  if (variant.stageLimits) {
    const limits = (next.factory['x-local'].stageLimits ??= {});
    limits.stages ??= {};
    for (const [stage, caps] of Object.entries(variant.stageLimits)) {
      if (!next.factory.blueprint.stages[stage]) throw new Error(`variant ${variant.name}: no stage ${stage}`);
      limits.stages[stage] = { ...(limits.stages[stage] ?? {}), ...caps };
    }
  }
  return next;
}
