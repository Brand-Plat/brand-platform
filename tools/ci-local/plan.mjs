// Turns .github/workflows/ci.yml into one bash script per job, so `pnpm ci:local` runs exactly the steps CI runs
// (factory/DECISIONS.md FD-004). Pure: it reads no files and starts nothing; run.mjs does that.
//
// What CI does that a script cannot is mapped here, and only here:
//   actions/checkout       the pull request's merge commit (origin/<base> merged with the head, as GitHub's
//                          refs/pull/N/merge), cloned to the step's fetch-depth (1 by default; 0 is full history);
//   actions/setup-node,    the node, pnpm and Python versions are baked into the image; the step checks that the
//   pnpm/action-setup,     image has the version the workflow asks for;
//   actions/setup-python
//   services               run.mjs starts each one and the job shares its network, as a runner's localhost does;
//   ${{ ... }}             the expressions CI uses, from a pull-request context (see CONTEXT_PATHS).
// Anything else (an unknown action, expression or keyword) throws, so CI cannot grow a step the mirror skips.
export const KNOWN_ACTIONS = ['actions/checkout', 'actions/setup-node', 'pnpm/action-setup', 'actions/setup-python'];
const JOB_KEYS = new Set(['name', 'runs-on', 'timeout-minutes', 'steps', 'services', 'needs', 'if', 'permissions', 'env']);
const STEP_KEYS = new Set(['name', 'uses', 'with', 'run', 'env', 'id', 'if', 'shell', 'timeout-minutes']);

function tokens(text) {
  const out = [];
  const re = /\s*(?:('(?:[^']|'')*')|(\d+(?:\.\d+)?)|(==|!=|&&|\|\||[!()[\],.])|([A-Za-z_][\w-]*))/y;
  let at = 0;
  while (at < text.length) {
    re.lastIndex = at;
    const m = re.exec(text);
    if (!m) {
      if (/^\s*$/.test(text.slice(at))) break;
      throw new Error(`ci-local cannot read the expression \`${text}\``);
    }
    at = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'str', v: m[1].slice(1, -1).replaceAll("''", "'") });
    else if (m[2] !== undefined) out.push({ t: 'num', v: Number(m[2]) });
    else if (m[3] !== undefined) out.push({ t: m[3] });
    else out.push({ t: 'id', v: m[4] });
  }
  return out;
}

/** Evaluates one ${{ }} expression against a context object; functions are always(), success() and toJSON(). */
export function evaluate(text, context) {
  const ts = tokens(text);
  let i = 0;
  const peek = (t) => ts[i]?.t === t;
  const take = (t) => {
    if (!peek(t)) throw new Error(`ci-local cannot read the expression \`${text}\``);
    return ts[i++];
  };
  const truthy = (v) => v !== '' && v !== 0 && v !== false && v !== null && v !== undefined;
  const primary = () => {
    if (peek('!')) {
      i++;
      return !truthy(primary());
    }
    if (peek('(')) {
      i++;
      const v = or();
      take(')');
      return v;
    }
    if (peek('str') || peek('num')) return ts[i++].v;
    const name = take('id').v;
    if (name === 'true' || name === 'false') return name === 'true';
    if (name === 'null') return null;
    if (peek('(')) {
      i++;
      const args = [];
      while (!peek(')')) {
        args.push(or());
        if (peek(',')) i++;
      }
      take(')');
      if (name === 'always') return true;
      if (name === 'success') return context.__success ?? true;
      if (name === 'toJSON') return JSON.stringify(args[0], null, 2);
      throw new Error(`ci-local does not know the function ${name}() in \`${text}\``);
    }
    const path = [name];
    while (peek('.')) {
      i++;
      path.push(take('id').v);
    }
    const key = path.join('.');
    if (!Object.hasOwn(context, key)) throw new Error(`ci-local does not know \`${key}\` in \`${text}\`; add it to the context in tools/ci-local/plan.mjs`);
    return context[key];
  };
  const compare = () => {
    let left = primary();
    while (peek('==') || peek('!=')) {
      const op = ts[i++].t;
      const right = primary();
      left = op === '==' ? left === right : left !== right;
    }
    return left;
  };
  const and = () => {
    let left = compare();
    while (peek('&&')) {
      i++;
      const right = compare();
      left = truthy(left) ? right : left;
    }
    return left;
  };
  const or = () => {
    let left = and();
    while (peek('||')) {
      i++;
      const right = and();
      left = truthy(left) ? left : right;
    }
    return left;
  };
  const value = or();
  if (i !== ts.length) throw new Error(`ci-local cannot read the expression \`${text}\``);
  return value;
}

/** Replaces every ${{ }} in a string, as GitHub does before a step runs. */
export function substitute(text, context) {
  return String(text).replace(/\$\{\{([\s\S]*?)\}\}/g, (_, expr) => {
    const v = evaluate(expr.trim(), context);
    return v === null || v === undefined ? '' : String(v);
  });
}

const condition = (text, context) => {
  const expr = String(text).trim().replace(/^\$\{\{([\s\S]*)\}\}$/, '$1').trim();
  const v = evaluate(expr, context);
  return v !== '' && v !== 0 && v !== false && v !== null && v !== undefined;
};

/** The context of a pull request into `base` from `head`, the event CI's required checks run on. */
export function pullRequestContext({ workflow, base, head, title, body, baseSha }) {
  return {
    'github.event_name': 'pull_request',
    'github.workflow': workflow,
    'github.ref': 'refs/pull/local/merge',
    'github.base_ref': base,
    'github.head_ref': head,
    'github.event.pull_request.title': title,
    'github.event.pull_request.body': body,
    'github.event.pull_request.base.sha': baseSha,
  };
}

const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');
const exportLine = (k, v) => {
  if (!/^[A-Za-z_]\w*$/.test(k)) throw new Error(`ci-local cannot export the variable name ${k}`);
  return `export ${k}="$(printf %s ${b64(v)} | base64 -d)"`;
};

function versionCheck(uses, inputs, repo) {
  if (uses === 'actions/setup-node' || uses === 'pnpm/action-setup') {
    const engines = repo.packageJson.devEngines ?? {};
    const want = uses === 'actions/setup-node' ? engines.runtime?.version : engines.packageManager?.version;
    if (uses === 'actions/setup-node' && inputs['node-version-file'] !== 'package.json') throw new Error('ci-local expects setup-node to read package.json');
    const cmd = uses === 'actions/setup-node' ? 'node --version | sed s/^v//' : 'pnpm --version';
    return [`have="$(${cmd})"`, `[ "$have" = "${want}" ] || { echo "ci-local image has ${uses} $have, the workflow wants ${want}; rerun to rebuild"; exit 1; }`];
  }
  const want = inputs['python-version'] ?? (inputs['python-version-file'] ? repo.files[inputs['python-version-file']]?.trim() : undefined);
  if (!want) throw new Error('ci-local cannot tell which Python setup-python wants');
  return [`have="$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')"`, `[ "$have" = "${want}" ] || { echo "ci-local image has Python $have, the workflow wants ${want}"; exit 1; }`];
}

// ref: the commit under test, one ref per commit so two pushes from worktrees of one repository never share it (FD-013)
function checkoutLines(base, depth, ref) {
  const merge = [
    'git init -q "$1" && cd "$1"',
    'git remote add origin /src.git',
    "git config remote.origin.fetch '+refs/remotes/origin/*:refs/remotes/origin/*'",
    `{ git fetch -q origin '+refs/remotes/origin/*:refs/remotes/origin/*' '+${ref}:refs/ci-local/head' || { echo "ci-local could not fetch ${ref} from the repository; another run may have removed it"; exit 1; }; }`,
    `git checkout -q --detach "origin/${base}"`,
    'git -c user.name=ci-local -c user.email=ci-local@example.invalid merge -q --no-ff --no-edit refs/ci-local/head'
      + ' || { echo "the branch does not merge cleanly into origin/' + base + '; GitHub would not run CI"; exit 1; }',
  ];
  const lines = [
    "git config --global --add safe.directory '*'",
    `merge_into() { ${merge.join(' && ')}; }`,
  ];
  if (depth === 0) return [...lines, 'merge_into "$GITHUB_WORKSPACE" || exit 1', 'cd "$GITHUB_WORKSPACE"'];
  return [
    ...lines,
    '( merge_into "$RUNNER_TEMP/merge" && git branch -q ci-local-merge ) || exit 1',
    `git clone -q --no-tags --depth=${depth} --branch ci-local-merge "file://$RUNNER_TEMP/merge" "$GITHUB_WORKSPACE" || exit 1`,
    'cd "$GITHUB_WORKSPACE" && git checkout -q --detach && git branch -q -D ci-local-merge',
  ];
}

// The one job that may use this machine's Docker (founder, 2026-12-31, docs/testing/VERIFICATION_LOG.md), and the only step
// that asks for it. A step is compared whole and untrimmed, as Bash gets it: text that merely mentions the command gives no access (TM-037).
const DOCKER_JOB = 'harness-gate';
const DOCKER_STEP = /^pnpm test:int(?: -- \w[\w./-]*)?\n?$/;

// Refuses a step the mirror would not run as GitHub does (FD-004), before planJobs decides on Docker by what the steps run
function checkStep(step, where) {
  for (const key of Object.keys(step)) if (!STEP_KEYS.has(key)) throw new Error(`ci-local does not know the step key ${key} (${where})`);
  if (step.if !== undefined || step.shell !== undefined) throw new Error(`ci-local does not handle a step's if: or shell: yet (${where})`);
  if ((step.uses === undefined) === (step.run === undefined)) throw new Error(`a step has either uses: or run: (${where})`);
  if (step.uses !== undefined && !KNOWN_ACTIONS.includes(String(step.uses).split('@')[0])) {
    throw new Error(`ci-local does not know the action ${step.uses} (${where}); map it in tools/ci-local/plan.mjs`);
  }
}

/**
 * Every job of a workflow as { id, name, needs, if, timeout, services, docker, script }, in workflow order. `docker` is
 * true for harness-gate when it runs `pnpm test:int`, which starts PostgreSQL itself and so needs Docker (T0-148).
 * `repo` is { packageJson, files } for the version checks. A job whose `if:` is false has script null.
 */
export function planJobs(workflow, context, repo, dependent = false) {
  const jobs = [];
  for (const [id, job] of Object.entries(workflow.jobs ?? {})) {
    for (const key of Object.keys(job)) if (!JOB_KEYS.has(key)) throw new Error(`ci-local does not know the job key ${key} (job ${id})`);
    (job.steps ?? []).forEach((step, n) => checkStep(step, `job ${id}, step ${n + 1}`));
    const needs = [job.needs ?? []].flat();
    const docker = id === DOCKER_JOB && (job.steps ?? []).some((step) => DOCKER_STEP.test(step.run ?? ''));
    if (needs.length && !dependent) {
      jobs.push({ id, name: job.name ?? id, needs, if: job.if, timeout: Number(job['timeout-minutes'] ?? 360), services: [], docker, script: undefined, raw: job });
      continue;
    }
    const runs = dependent || job.if === undefined ? true : condition(job.if, context);
    const services = Object.entries(job.services ?? {}).map(([name, s]) => ({
      name,
      image: s.image,
      env: Object.fromEntries(Object.entries(s.env ?? {}).map(([k, v]) => [k, substitute(v, context)])),
      health: /--health-cmd "([^"]+)"/.exec(s.options ?? '')?.[1],
    }));
    const lines = ['set -uo pipefail', 'export CI=true GITHUB_ACTIONS=true', `export GITHUB_WORKSPACE=/home/runner/work/repo RUNNER_TEMP=/home/runner/work/_temp`, 'mkdir -p "$RUNNER_TEMP"'];
    for (const [k, v] of Object.entries(job.env ?? {})) lines.push(exportLine(k, substitute(v, context)));
    let checkedOut = false;
    (job.steps ?? []).forEach((step, n) => {
      const title = step.name ?? step.uses ?? `step ${n + 1}`;
      lines.push(`echo; echo "::: ${title.replaceAll('"', "'")}"`);
      if (step.uses) {
        const uses = step.uses.split('@')[0];
        if (uses === 'actions/checkout') {
          const depth = Number(step.with?.['fetch-depth'] ?? 1);
          if (!Number.isInteger(depth) || depth < 0) throw new Error(`ci-local cannot read fetch-depth ${step.with['fetch-depth']} (job ${id})`);
          lines.push(...checkoutLines(context['github.base_ref'], depth, context.__ref ?? 'refs/ci-local/head'));
          checkedOut = true;
        } else {
          lines.push('(', ...versionCheck(uses, step.with ?? {}, repo), `) || exit 1`);
        }
        return;
      }
      if (!checkedOut) lines.push('cd "$HOME"');
      const env = Object.entries(step.env ?? {}).map(([k, v]) => exportLine(k, substitute(v, context)));
      const body = substitute(step.run, context);
      lines.push(`( ${env.join('; ')}${env.length ? '; ' : ''}bash --noprofile --norc -eo pipefail -c "$(printf %s ${b64(body)} | base64 -d)" ) || { echo "::: failed: ${title.replaceAll('"', "'")}"; exit 1; }`);
    });
    lines.push('echo; echo "::: job passed"');
    jobs.push({ id, name: job.name ?? id, needs, if: job.if, timeout: Number(job['timeout-minutes'] ?? 360), services, docker, script: runs ? lines.join('\n') + '\n' : null, raw: job });
  }
  return jobs;
}

/** The script of a job that needs others (the `gates` job), with `needs` known once they ran. */
export function planDependent(job, context, results, repo) {
  const needs = Object.fromEntries(job.needs.map((n) => [n, { result: results[n] ?? 'skipped', outputs: {} }]));
  const ctx = { ...context, needs, __success: job.needs.every((n) => results[n] === 'success') };
  const runs = job.if === undefined ? ctx.__success : condition(job.if, ctx);
  if (!runs) return null;
  return planJobs({ jobs: { [job.id]: job.raw } }, ctx, repo, true)[0].script;
}

