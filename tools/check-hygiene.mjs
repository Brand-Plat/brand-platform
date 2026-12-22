#!/usr/bin/env node
// Repository hygiene gate (ADR-0033, docs/process/ENGINEERING_WORKFLOW.md). No dependencies.
//
//   node tools/check-hygiene.mjs [--root DIR] [--staged | --since REF] [--files a.ts b.ts]
//
// Rules, each reported as `path:line: rule: message`; exit status 1 when any rule fails.
//   todo-without-task      an unfinished-work marker must carry a task id in brackets and the task must exist
//   commented-out-code     a comment line that parses as a statement (heuristic)
//   comment-without-source a comment the change adds (--staged, or --since REF) links no URL and cites no document id
//                          of ours; doc comments on exports and tool directives are exempt (factory/DECISIONS.md FD-006)
//   suppression            blanket type-check and lint suppressions are banned; the others need a written reason
//                          of at least ten characters
//   undeclared-import      a package imported from apps/ or packages/ source is not declared by the nearest package.json
//   dev-dependency-in-src  production source imports a devDependency
//   exact-version          a dependency under apps/ or packages/ is not an exact version, workspace: or catalog:
//   exotic-source          a dependency comes from a git, http, file or link source
//   register-missing       a runtime dependency has no row in docs/architecture/DEPENDENCY_REGISTER.md
//   register-stale         a register row names a package nobody declares
//   register-review        a package still marked `review` is declared in packages/ or apps/server
//   runtime-pin-drift      Node.js major or pnpm version differs between the pin files
//   chance-absence         a test asserts that a 1-3 letter pattern is absent, which a random temp-directory name can
//                          contain, so it fails by chance (factory/DECISIONS.md FD-005)
import { builtinModules } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TASK_ID = /\b(?:T[0-9A-E]|S|X|DA)-\d{3}\b/;
const TAGS = ['TODO', 'FIXME', 'HACK', 'XXX'];
const JS_EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.tsx', '.jsx']);
const SYNTAX = {
  js: { line: '//', block: ['/*', '*/'], quotes: ['"', "'", '`'] },
  css: { line: null, block: ['/*', '*/'], quotes: ['"', "'"] },
  hash: { line: '#', block: null, quotes: ['"', "'"], wordStart: true },
  py: { line: '#', block: null, quotes: ['"', "'"], triple: true },
  sql: { line: '--', block: ['/*', '*/'], quotes: ["'"] },
};
const EXT_SYNTAX = {
  '.css': 'css', '.py': 'py', '.sh': 'hash', '.yml': 'hash', '.yaml': 'hash', '.sql': 'sql',
};
for (const ext of JS_EXT) EXT_SYNTAX[ext] = 'js';
const SCAN_DIRS = ['apps', 'packages', 'infra', 'tools', 'tests', 'src', '.github', '.githooks'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'fixtures', '__pycache__', 'graphify-out']);
const SOURCE = new RegExp([
  String.raw`https?://`,
  String.raw`\b(?!(?:SHA|UTF|AES|ISO)-)[A-Z][A-Z0-9]{0,5}(?:-[A-Z]{2,8})?-\d{3}\b`,
  String.raw`\bADR-\d{4}\b`,
  String.raw`(?:^|[\s(\[\`'"])(?:docs|factory)/[\w./-]+`,
].join('|'));
const TOOL_DIRECTIVE = /^(?:\/ ?<reference\b|@ts-check\b|@vitest-environment\b|@jsx|global\s|eslint-env\b|shellcheck\b|noqa\b|type:|pragma\b|-\*-)/;
const DIRECTIVE = /^(?:@ts-|eslint-|biome-|prettier-|istanbul|c8\b|jscpd|region|endregion|#region|#endregion|vitest-)/;
const PRODUCTION_FILE = /\/src\//;
const TEST_OR_CONFIG = /(?:\.(?:test|spec|int\.test)\.[cm]?[jt]sx?$|\/tests?\/|\/e2e\/|\.config\.[cm]?[jt]s$|\/vitest\.|\/stories\/)/;

const REGEX_AFTER = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', '+', '-', '*', '%', '~', '^', '<', '>']);
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

function skipRegex(text, start) {
  let inClass = false;
  for (let j = start + 1; j < text.length; j += 1) {
    const c = text[j];
    if (c === '\\') { j += 1; continue; }
    if (c === '\n') return j;
    if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) {
      let k = j + 1;
      while (k < text.length && /[a-z]/i.test(text[k])) k += 1;
      return k;
    }
  }
  return text.length;
}

export function extractComments(text, syntaxName) {
  const syntax = SYNTAX[syntaxName];
  const comments = [];
  let i = 0;
  let line = 1;
  const n = text.length;
  let prev = '';
  let word = '';
  let gap = false;
  while (i < n) {
    const ch = text[i];
    if (ch === '\n') { line += 1; i += 1; gap = true; continue; }
    if (syntax.block && text.startsWith(syntax.block[0], i)) {
      const end = text.indexOf(syntax.block[1], i + 2);
      const stop = end === -1 ? n : end;
      const body = text.slice(i + 2, stop);
      const parts = body.split('\n');
      comments.push({ kind: 'block', startLine: line, start: i, end: end === -1 ? n : end + 2, lines: parts.map((t, k) => ({ line: line + k, text: t })) });
      line += parts.length - 1;
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (syntax.line && text.startsWith(syntax.line, i) && !(syntax.line === '#' && i === 0 && text.startsWith('#!')) && !(syntax.wordStart && i > 0 && !/\s/.test(text[i - 1]))) {
      let end = text.indexOf('\n', i);
      if (end === -1) end = n;
      comments.push({ kind: 'line', startLine: line, start: i, end, lines: [{ line, text: text.slice(i + syntax.line.length, end) }] });
      i = end;
      continue;
    }
    if (syntaxName === 'js' && ch === '/' && (REGEX_AFTER.has(prev) || REGEX_AFTER_WORD.has(word))) {
      i = skipRegex(text, i);
      prev = 'a';
      word = '';
      gap = false;
      continue;
    }
    if (syntax.triple && syntax.quotes.includes(ch) && text.startsWith(ch.repeat(3), i)) {
      const close = text.indexOf(ch.repeat(3), i + 3);
      const stop = close === -1 ? n : close + 3;
      for (let k = i; k < stop; k += 1) if (text[k] === '\n') line += 1;
      i = stop;
      continue;
    }
    if (syntax.quotes.includes(ch)) {
      prev = ch;
      word = '';
      gap = false;
      const multiline = ch === '`';
      i += 1;
      while (i < n) {
        const c = text[i];
        if (c === '\\') { i += 2; continue; }
        if (c === '\n') { line += 1; if (!multiline) break; }
        if (c === ch) { i += 1; break; }
        i += 1;
      }
      continue;
    }
    if (/\s/.test(ch)) gap = true;
    else {
      word = /[\w$]/.test(ch) ? (!gap && /[\w$]/.test(prev) ? word + ch : ch) : '';
      prev = ch;
      gap = false;
    }
    i += 1;
  }
  return comments;
}

function codeLike(raw) {
  const t = raw.replace(/^\s*\*?\s?/, '').trim();
  if (!t || DIRECTIVE.test(t)) return false;
  if (/^(?:const|let|var|function|class|import|export|return|await|throw|if|for|while|switch|try|catch|else|do)\b.*[;{}()]\s*$/.test(t)) return true;
  if (/^[\w$.]+(?:\[[^\]]*\])?\([^)]*\)\s*;?$/.test(t)) return true;
  if (/^[\w$.]+\s*=\s*[^=].*;\s*$/.test(t)) return true;
  if (/^[})\]];?,?$/.test(t)) return true;
  return false;
}

export function checkComments(file, comments, taskIds) {
  const problems = [];
  const add = (line, rule, message) => problems.push({ file, line, rule, message });
  for (const comment of comments) {
    const inExample = comment.lines.some((l) => /@example\b/.test(l.text));
    for (const { line, text } of comment.lines) {
      for (const tag of TAGS) {
        const match = new RegExp(`\\b${tag}\\b(?:\\(([^)]*)\\))?`).exec(text);
        if (!match) continue;
        const id = match[1];
        if (!id || !new RegExp(`^${TASK_ID.source}$`).test(id.trim())) {
          add(line, 'todo-without-task', `${tag} needs a task id: write ${tag}(T0-041): reason`);
        } else if (taskIds.size > 0 && !taskIds.has(id.trim())) {
          add(line, 'todo-without-task', `${tag}(${id}) names a task that is not in the task files`);
        }
      }
      if (/@ts-ignore\b/.test(text)) add(line, 'suppression', '@ts-ignore is banned; use @ts-expect-error with a reason');
      if (/@ts-nocheck\b/.test(text)) add(line, 'suppression', '@ts-nocheck is banned');
      const expect = /@ts-expect-error\b(.*)$/.exec(text);
      if (expect && expect[1].replace(/^[\s:-]+/, '').trim().length < 10) {
        add(line, 'suppression', '@ts-expect-error needs a reason of at least ten characters');
      }
      const disable = /eslint-disable(?:-next-line|-line)?\b(.*)$/.exec(text);
      if (disable) {
        const rest = disable[1].replace(/\*\/\s*$/, '');
        const [rules, ...reasonParts] = rest.split(/\s--\s/);
        if (!rules.trim()) add(line, 'suppression', 'blanket eslint-disable is banned; name the rule');
        if (reasonParts.join(' ').trim().length < 10) add(line, 'suppression', 'eslint-disable needs `-- reason` of at least ten characters');
      }
      const biome = /biome-ignore(?:-all|-start|-end)?\b([^:]*):?(.*)$/.exec(text);
      if (biome && biome[2].trim().length < 10 && !/biome-ignore-end/.test(text)) {
        add(line, 'suppression', 'biome-ignore needs an explanation after the colon of at least ten characters');
      }
      if (!inExample && codeLike(text)) add(line, 'commented-out-code', 'comment looks like code; delete it (git keeps history)');
    }
  }
  return problems;
}

function isDirective(text) {
  const t = text.replace(/^\s*\*?\s?/, '').trim();
  return DIRECTIVE.test(t) || TOOL_DIRECTIVE.test(t);
}

function exportedDoc(comment, sourceLines) {
  if (comment.kind !== 'block' || !comment.lines[0].text.startsWith('*')) return false;
  for (let i = comment.lines.at(-1).line; i < sourceLines.length; i += 1) {
    if (sourceLines[i].trim()) return /^\s*export\b/.test(sourceLines[i]);
  }
  return false;
}

export function checkCommentSources(file, comments, text, added) {
  if (!added || /\.ya?ml$/.test(file)) return [];
  const lines = added.get(file);
  if (!lines || lines.size === 0) return [];
  const sourceLines = text.split('\n');
  const groups = [];
  for (const comment of comments) {
    const last = groups.at(-1);
    if (comment.kind === 'line' && last?.kind === 'line' && comment.startLine === last.lines.at(-1).line + 1) {
      last.lines.push(...comment.lines);
      last.comments.push(comment);
    } else {
      groups.push({ kind: comment.kind, comments: [comment], lines: [...comment.lines] });
    }
  }
  const problems = [];
  for (const group of groups) {
    if (!group.lines.some((l) => lines.has(l.line))) continue;
    const words = group.lines.map((l) => l.text).filter((t) => t.replace(/[\s*]/g, ''));
    if (words.length === 0 || words.every(isDirective) || words.some((t) => SOURCE.test(t))) continue;
    if (group.comments.some((c) => exportedDoc(c, sourceLines))) continue;
    problems.push({
      file,
      line: group.lines[0].line,
      rule: 'comment-without-source',
      message: 'a comment must link a URL or cite one of our documents (a task, requirement, rule, gate, FD- or ADR- id, or a docs/ path);'
        + ' if it explains a workaround, fix the cause instead; if it states a rule, make the rule a check (FD-006)',
    });
  }
  return problems;
}

function gitLines(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function sinceBase(root, ref) {
  try { return gitLines(root, ['merge-base', ref, 'HEAD']).trim(); } catch { /* falls through to the plain ref (FD-006) */ }
  try { return gitLines(root, ['rev-parse', '--verify', `${ref}^{commit}`]).trim(); } catch {
    throw new Error(`--since ${ref}: no such commit; fetch it first (CI checks out with fetch-depth 2, FD-006)`);
  }
}

export function addedLines(root, options) {
  let range;
  if (options.staged) range = ['--cached'];
  else if (options.since) range = [sinceBase(root, options.since)];
  else return null;
  const out = gitLines(root, ['diff', ...range, '-U0', '--no-color', '--no-ext-diff', '--diff-filter=ACMR']);
  const added = new Map();
  let file = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.startsWith('+++ b/') ? line.slice(6) : null;
      if (file && !added.has(file)) added.set(file, new Set());
      continue;
    }
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || !file) continue;
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    for (let k = 0; k < count; k += 1) added.get(file).add(Number(hunk[1]) + k);
  }
  return added;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function walk(root, dir, out) {
  let entries;
  try { entries = readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || (entry.name.startsWith('.') && !['.github', '.githooks'].includes(entry.name))) continue;
      walk(root, rel, out);
    } else if (entry.isFile()) out.push(rel);
  }
}

function listFiles(root, options) {
  if (options.files.length > 0) return options.files;
  if (options.staged) {
    const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], { cwd: root, encoding: 'utf8' });
    return out.split('\n').filter(Boolean);
  }
  const out = [];
  for (const dir of SCAN_DIRS) walk(root, dir, out);
  return out;
}

function loadTaskIds(root) {
  // docs/product/TASKS.md is generated from docs/product/tasks.yaml (tools/tasks/render.py) and checked fresh
  // by tools/tasks/check.py, so reading the index reads the backlog without a YAML parser.
  const ids = new Set();
  const row = /^\|\s*((?:T[0-9A-E]|S|X)-\d{3})\s*\|/gm;
  const file = path.join(root, 'docs/product/TASKS.md');
  if (existsSync(file)) for (const m of readFileSync(file, 'utf8').matchAll(row)) ids.add(m[1]);
  return ids;
}

function importSpecifiers(text) {
  const found = [];
  const patterns = [
    /\bimport\s+(type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bexport\s+(type\s+)?(?:[\w*${}\s,]+?\s+)from\s+['"]([^'"]+)['"]/g,
    /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  patterns.forEach((re, index) => {
    for (const m of text.matchAll(re)) {
      const spec = index < 2 ? m[2] : m[1];
      const typeOnly = index < 2 && Boolean(m[1]);
      const line = text.slice(0, m.index).split('\n').length;
      found.push({ spec, typeOnly, line });
    }
  });
  return found;
}

function packageName(spec) {
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

function nearestManifest(root, rel) {
  let dir = path.posix.dirname(rel);
  while (dir && dir !== '.') {
    const file = path.join(root, dir, 'package.json');
    if (existsSync(file)) return { dir, manifest: readJson(file) };
    dir = path.posix.dirname(dir);
  }
  return null;
}

function checkImports(root, rel, text, problems) {
  if (!/^(?:apps|packages)\//.test(rel) || !JS_EXT.has(path.extname(rel))) return;
  const nearest = nearestManifest(root, rel);
  if (!nearest) return;
  const { manifest } = nearest;
  const runtime = new Set([...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {}), ...Object.keys(manifest.optionalDependencies ?? {})]);
  const dev = new Set(Object.keys(manifest.devDependencies ?? {}));
  const builtins = new Set([...builtinModules, ...builtinModules.map((b) => `node:${b}`)]);
  const productionFile = PRODUCTION_FILE.test(`/${rel}`) && !TEST_OR_CONFIG.test(`/${rel}`);
  for (const { spec, typeOnly, line } of importSpecifiers(text)) {
    if (spec.startsWith('.') || spec.startsWith('#') || spec.startsWith('@/') || spec.startsWith('~/') || spec.startsWith('/')) continue;
    if (builtins.has(spec) || builtins.has(spec.split('/')[0]) || spec.startsWith('node:')) continue;
    const name = packageName(spec);
    if (name === manifest.name) continue;
    const isRuntime = runtime.has(name);
    const isDev = dev.has(name);
    if (!isRuntime && !isDev) {
      problems.push({ file: rel, line, rule: 'undeclared-import', message: `${name} is imported but not declared in ${nearest.dir}/package.json` });
    } else if (!isRuntime && isDev && productionFile && !typeOnly && !name.startsWith('@types/')) {
      problems.push({ file: rel, line, rule: 'dev-dependency-in-src', message: `${name} is a devDependency but production source imports it` });
    }
  }
}

function manifestPaths(root) {
  const out = [];
  for (const top of ['apps', 'packages']) {
    const dir = path.join(root, top);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const file = path.join(top, name, 'package.json');
      if (existsSync(path.join(root, file)) && statSync(path.join(root, top, name)).isDirectory()) out.push(file.split(path.sep).join('/'));
    }
  }
  return out;
}

function parseRegister(root) {
  const file = path.join(root, 'docs/architecture/DEPENDENCY_REGISTER.md');
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8');
  const block = /<!-- register:start -->([\s\S]*?)<!-- register:end -->/.exec(text);
  const rows = new Map();
  if (!block) return rows;
  for (const line of block[1].split('\n')) {
    if (!line.startsWith('|') || /^\|\s*(?:Package|-)/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const name = cells[0]?.replace(/`/g, '');
    if (name) rows.set(name, cells[cells.length - 1] ?? '');
  }
  return rows;
}

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const EXOTIC = /^(?:git(?:\+\w+)?:|github:|gitlab:|bitbucket:|https?:|file:|link:)|^[\w.-]+\/[\w.-]+(?:#.*)?$/;

// A package's own node_modules/.bin comes before the root's, so a TypeScript there would replace the pinned tsc.
const TYPESCRIPT_PACKAGES = new Set(['typescript', '@typescript/native', '@typescript/typescript6', '@typescript/native-preview']);

function checkManifests(root, problems) {
  const declared = new Set();
  const register = parseRegister(root);
  for (const rel of manifestPaths(root)) {
    const manifest = readJson(path.join(root, rel));
    for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const name of Object.keys(manifest[field] ?? {}).filter((n) => TYPESCRIPT_PACKAGES.has(n))) {
        problems.push({ file: rel, line: 1, rule: 'typescript-root-only', message: `${name} is declared in ${field}; only the root package.json may declare TypeScript, so every package's tsc is the pinned TypeScript 7 (ADR-0045)` });
      }
    }
    for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
      for (const [name, version] of Object.entries(manifest[field] ?? {})) {
        const spec = String(version);
        const workspace = spec.startsWith('workspace:') || spec.startsWith('catalog:');
        if (!workspace && EXOTIC.test(spec)) {
          problems.push({ file: rel, line: 1, rule: 'exotic-source', message: `${name}@${spec} does not come from the registry` });
        } else if (!workspace && !EXACT.test(spec)) {
          problems.push({ file: rel, line: 1, rule: 'exact-version', message: `${name}@${spec} must be an exact version` });
        }
        if (field !== 'devDependencies' && !spec.startsWith('workspace:')) {
          declared.add(name);
          if (register === null) {
            problems.push({ file: rel, line: 1, rule: 'register-missing', message: `${name} has no register: docs/architecture/DEPENDENCY_REGISTER.md is missing` });
          } else if (!register.has(name)) {
            problems.push({ file: rel, line: 1, rule: 'register-missing', message: `${name} has no row in docs/architecture/DEPENDENCY_REGISTER.md` });
          } else if (register.get(name) === 'review' && (rel.startsWith('packages/') || rel.startsWith('apps/server/'))) {
            problems.push({ file: rel, line: 1, rule: 'register-review', message: `${name} is still marked review in the register` });
          }
        }
      }
    }
  }
  if (register) {
    for (const name of register.keys()) {
      if (!declared.has(name)) problems.push({ file: 'docs/architecture/DEPENDENCY_REGISTER.md', line: 1, rule: 'register-stale', message: `${name} is in the register but no package declares it` });
    }
  }
}

// ADR-0045: once the root package.json has devEngines, it is the only version file and its pins are exact.
const OTHER_PIN_FILES = ['.mise.toml', '.tool-versions', '.nvmrc', '.node-version'];

function checkDevEngines(json, root, problems, note, nodeMajors, pnpmVersions) {
  const pin = (field, name) => [json.devEngines[field]].flat().find((entry) => entry?.name === name);
  const fail = (message) => problems.push({ file: 'package.json', line: 1, rule: 'runtime-pin-devengines', message });
  for (const [field, name, map] of [['runtime', 'node', nodeMajors], ['packageManager', 'pnpm', pnpmVersions]]) {
    const version = pin(field, name)?.version;
    if (!EXACT.test(version ?? '')) {
      fail(`devEngines.${field} must pin ${name} to an exact version, not ${JSON.stringify(version ?? null)}`);
      continue;
    }
    note(map, name === 'node' ? version.split('.')[0] : version, `package.json devEngines.${field}`);
  }
  for (const rel of OTHER_PIN_FILES.filter((f) => existsSync(path.join(root, f)))) {
    fail(`${rel} pins a version too; devEngines in package.json is the only version file`);
  }
  if (json.packageManager) fail('the packageManager field pins pnpm too; devEngines.packageManager is the only pnpm pin');
}

function checkPins(root, problems) {
  const nodeMajors = new Map();
  const pnpmVersions = new Map();
  const note = (map, key, source) => { if (!map.has(key)) map.set(key, []); map.get(key).push(source); };
  const read = (rel) => (existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : null);
  const mise = read('.mise.toml');
  if (mise) {
    const node = /^\s*node\s*=\s*"?(\d+)/m.exec(mise);
    if (node) note(nodeMajors, node[1], '.mise.toml');
    const pnpm = /pnpm"?\s*=\s*"(\d+\.\d+\.\d+)"/.exec(mise);
    if (pnpm) note(pnpmVersions, pnpm[1], '.mise.toml');
  }
  const toolVersions = read('.tool-versions');
  if (toolVersions) {
    const node = /^nodejs\s+(\d+)/m.exec(toolVersions);
    if (node) note(nodeMajors, node[1], '.tool-versions');
    const pnpm = /^pnpm\s+(\d+\.\d+\.\d+)/m.exec(toolVersions);
    if (pnpm) note(pnpmVersions, pnpm[1], '.tool-versions');
  }
  const nvmrc = read('.nvmrc');
  if (nvmrc) { const m = /(\d+)/.exec(nvmrc); if (m) note(nodeMajors, m[1], '.nvmrc'); }
  const rootManifest = read('package.json');
  if (rootManifest) {
    const json = JSON.parse(rootManifest);
    const engine = /(\d+)/.exec(json.engines?.node ?? '');
    if (engine) note(nodeMajors, engine[1], 'package.json engines.node');
    const pm = /^pnpm@(\d+\.\d+\.\d+)/.exec(json.packageManager ?? '');
    if (pm) note(pnpmVersions, pm[1], 'package.json packageManager');
    if (json.devEngines) checkDevEngines(json, root, problems, note, nodeMajors, pnpmVersions);
  }
  const workflowDir = path.join(root, '.github/workflows');
  if (existsSync(workflowDir)) {
    for (const name of readdirSync(workflowDir)) {
      if (!/\.ya?ml$/.test(name)) continue;
      const text = readFileSync(path.join(workflowDir, name), 'utf8');
      for (const m of text.matchAll(/node-version:\s*["']?(\d+)/g)) note(nodeMajors, m[1], `.github/workflows/${name}`);
      for (const m of text.matchAll(/pnpm\/action-setup[\s\S]{0,200}?version:\s*["']?(\d+\.\d+\.\d+)/g)) note(pnpmVersions, m[1], `.github/workflows/${name}`);
    }
  }
  const dockerfiles = [];
  walk(root, 'infra', dockerfiles);
  walk(root, 'apps', dockerfiles);
  for (const rel of dockerfiles.filter((f) => /(^|\/)Dockerfile[^/]*$/.test(f))) {
    for (const m of readFileSync(path.join(root, rel), 'utf8').matchAll(/^FROM\s+node:(\d+)/gm)) note(nodeMajors, m[1], rel);
  }
  for (const [label, map] of [['Node.js major', nodeMajors], ['pnpm version', pnpmVersions]]) {
    if (map.size > 1) {
      const detail = [...map.entries()].map(([v, sources]) => `${v} in ${sources.join(', ')}`).join('; ');
      problems.push({ file: '.', line: 1, rule: 'runtime-pin-drift', message: `${label} differs between pin files: ${detail}` });
    }
  }
}

const TEST_FILE = /\.(?:test|spec|int\.test)\.[cm]?[jt]sx?$/;
const CHANCE_ABSENCE = /(?:doesNotMatch\([^;]*?,\s*|\.not\.toMatch\(\s*)\/([A-Za-z0-9]{1,3})\/[a-z]*\s*[,)]/;

export function checkChanceAbsence(file, text) {
  if (!TEST_FILE.test(file)) return [];
  return text.split('\n').flatMap((line, i) => {
    const hit = CHANCE_ABSENCE.exec(line);
    return hit
      ? [{ file, line: i + 1, rule: 'chance-absence', message: `/${hit[1]}/ can appear inside a random temp-directory name, so this test fails by chance; assert on the exact value instead (a count, a parsed list, or /\\b${hit[1]}\\b/)` }]
      : [];
  });
}

export function run(root, options = { staged: false, files: [] }) {
  const problems = [];
  const taskIds = loadTaskIds(root);
  const files = listFiles(root, options);
  const added = addedLines(root, options);
  let scanned = 0;
  for (const rel of files) {
    const ext = path.extname(rel);
    const syntax = EXT_SYNTAX[ext];
    const full = path.join(root, rel);
    if (!syntax || !existsSync(full) || rel.split('/').some((p) => SKIP_DIRS.has(p))) continue;
    const text = readFileSync(full, 'utf8');
    scanned += 1;
    const comments = extractComments(text, syntax);
    problems.push(...checkComments(rel, comments, taskIds));
    problems.push(...checkCommentSources(rel, comments, text, added));
    checkImports(root, rel, text, problems);
    problems.push(...checkChanceAbsence(rel, text));
  }
  checkManifests(root, problems);
  checkPins(root, problems);
  return { problems, scanned };
}

function main(argv) {
  const options = { staged: false, since: null, files: [] };
  let root = path.resolve(HERE, '..');
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--staged') options.staged = true;
    else if (argv[i] === '--since') { options.since = argv[i + 1]; i += 1; }
    else if (argv[i].startsWith('--since=')) options.since = argv[i].slice('--since='.length);
    else if (argv[i] === '--root') { root = path.resolve(argv[i + 1]); i += 1; }
    else if (argv[i] === '--files') { options.files = argv.slice(i + 1); break; }
    else { console.error(`unknown argument ${argv[i]}`); return 2; }
  }
  let result;
  try { result = run(root, options); } catch (error) { console.error(error.message); return 2; }
  const { problems, scanned } = result;
  for (const p of problems) console.log(`${p.file}:${p.line}: ${p.rule}: ${p.message}`);
  if (problems.length > 0) { console.log(`${problems.length} hygiene problem(s) in ${scanned} file(s)`); return 1; }
  console.log(`hygiene OK (${scanned} files)`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
