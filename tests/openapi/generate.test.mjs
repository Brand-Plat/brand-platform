// G-019 (T0-171): `pnpm generate:openapi` writes the OpenAPI document and the client types, and refuses a change that
// breaks a client, compared with the document at the merge base of origin/main and HEAD.
// Each test runs the real command in a git repository of its own: only what it compares with and where it writes differ.
// Run: node --test tests/openapi/generate.test.mjs
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCUMENT = 'packages/contracts/openapi/openapi.json';
const TYPES = 'packages/api-client/src/generated/schema.ts';
const STALE = '// the output of an earlier run\n';

const committed = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

/** The committed document with an operation the server does not serve: taking it away breaks a client (G-019). */
function withRetiredRoute() {
  const document = JSON.parse(committed(DOCUMENT));
  document.paths['/retired'] = { get: { operationId: 'getRetired', responses: { 200: { description: 'x' } } } };
  return JSON.stringify(document);
}

function repository(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'openapi-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (rel, text) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
    git('add', '-A');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'change');
  };
  const read = (rel) => (existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : undefined);
  git('init', '-q', '-b', 'main');
  commit('README.md', 'x');
  return {
    root,
    git,
    commit,
    setMain: () => git('update-ref', 'refs/remotes/origin/main', 'HEAD'),
    generate: () =>
      new Promise((resolve) => {
        execFile(process.execPath, [path.join(ROOT, 'tools/openapi/generate.mjs'), '--root', root], (error, stdout, stderr) =>
          resolve({ status: error ? error.code : 0, text: `${stdout}${stderr}`, document: read(DOCUMENT), types: read(TYPES) }),
        );
      }),
  };
}

// each case waits for a process and has a repository of its own, so they run side by side (FD-015)
describe('G-019: pnpm generate:openapi', { concurrency: 4 }, () => {
  test('the first document needs no base', async (t) => {
    const repo = repository(t);
    repo.setMain();

    const result = await repo.generate();

    assert.equal(result.status, 0, result.text);
    assert.equal(result.document, committed(DOCUMENT), 'the committed document is stale: run pnpm generate:openapi');
    assert.equal(result.types, committed(TYPES), 'the committed client types are stale: run pnpm generate:openapi');
  });

  test('a second run writes the same bytes', async (t) => {
    const repo = repository(t);
    repo.setMain();

    const first = await repo.generate();
    const second = await repo.generate();

    assert.equal(first.status, 0, first.text);
    assert.deepEqual(second, first);
  });

  test('a breaking change fails and writes nothing', async (t) => {
    const repo = repository(t);
    repo.commit(TYPES, STALE);
    repo.commit(DOCUMENT, withRetiredRoute());
    repo.setMain();

    const result = await repo.generate();

    assert.equal(result.status, 1, result.text);
    assert.match(result.text, /GET \/retired \(getRetired\): /);
    assert.equal(result.document, withRetiredRoute());
    assert.equal(result.types, STALE);
  });

  test('compares with the merge base, not with main as it is now', async (t) => {
    const repo = repository(t);
    repo.commit(DOCUMENT, committed(DOCUMENT));
    const start = repo.git('rev-parse', 'HEAD');
    repo.commit(DOCUMENT, withRetiredRoute());
    repo.setMain();
    repo.git('checkout', '-q', '-b', 'feature', start);

    const result = await repo.generate();

    assert.equal(result.status, 0, result.text);
  });

  test('compares with the merge base, not with the branch as it is now', async (t) => {
    const repo = repository(t);
    repo.commit(DOCUMENT, withRetiredRoute());
    repo.setMain();
    repo.commit(DOCUMENT, committed(DOCUMENT));

    const result = await repo.generate();

    assert.equal(result.status, 1, result.text);
    assert.match(result.text, /getRetired/);
  });

  test('no merge base is an error', async (t) => {
    const result = await repository(t).generate();

    assert.equal(result.status, 1, result.text);
    assert.match(result.text, /merge base of origin\/main and HEAD/);
    assert.equal(result.document, undefined);
  });

  for (const [lost, object] of [
    ['the document itself', `HEAD:${DOCUMENT}`],
    ['the folder that holds it', `HEAD:${path.posix.dirname(DOCUMENT)}`],
    ['the whole tree of the commit', 'HEAD^{tree}'],
  ]) {
    test(`a base document git cannot read is an error: ${lost} is lost`, async (t) => {
      const repo = repository(t);
      repo.commit(DOCUMENT, committed(DOCUMENT));
      repo.setMain();
      const id = repo.git('rev-parse', object);
      rmSync(path.join(repo.root, '.git/objects', id.slice(0, 2), id.slice(2)));

      const result = await repo.generate();

      assert.equal(result.status, 1, result.text);
      assert.match(result.text, /cannot read packages\/contracts\/openapi\/openapi\.json at the merge base/);
      assert.equal(result.types, undefined);
    });
  }

  for (const text of ['not JSON', 'null', '0', 'false', '""', '{}', ...['null', 'true', '1', '[]', '[{}]', '{"/bags":null}', '{"/bags":1}', '{"/bags":[]}', '{"bags":{}}'].map((paths) => `{"paths":${paths}}`)]) {
    test(`a base document that is not an OpenAPI document is an error: ${text}`, async (t) => {
      const repo = repository(t);
      repo.commit(TYPES, STALE);
      repo.commit(DOCUMENT, text);
      repo.setMain();

      const result = await repo.generate();

      assert.equal(result.status, 1, result.text);
      assert.match(result.text, /cannot read packages\/contracts\/openapi\/openapi\.json at the merge base/);
      assert.deepEqual([result.document, result.types], [text, STALE]);
    });
  }
});

test('G-019: client types with a wrong field do not compile', () => {
  const folder = path.join(ROOT, 'packages/api-client');
  const entry = path.join(folder, 'test/generated.test.ts');
  const { config } = ts.readConfigFile(path.join(folder, 'tsconfig.json'), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, folder);
  // one program for both faults, because checking the contracts takes seconds (FD-015); `pnpm typecheck` passes without them
  const planted = committed(TYPES)
    .replace('ok: boolean;', 'ok: string;')
    .replace(/^ {4}getHealthLive: \{$/m, '    getNothing: {');
  const host = ts.createCompilerHost(options);
  const { getSourceFile } = host;
  host.getSourceFile = (file, version, ...rest) =>
    path.resolve(file) === path.join(ROOT, TYPES) ? ts.createSourceFile(file, planted, version) : getSourceFile(file, version, ...rest);

  const program = ts.createProgram([entry], options, host);
  const errors = program.getSemanticDiagnostics(program.getSourceFile(entry));

  const messages = errors.map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'));
  assert.equal(messages.length, 1, messages.join('\n'));
  assert.match(messages[0], /missing the following properties .*: (getHealthReady, getNothing|getNothing, getHealthReady)$/);
});
