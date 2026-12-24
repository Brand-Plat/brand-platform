#!/usr/bin/env node
// `pnpm ci:local`: runs .github/workflows/ci.yml on this machine, as it would run on a pull request from the current
// branch into main, so a push is never the first time CI sees a change (factory/DECISIONS.md FD-004).
//
//   pnpm ci:local [job ...] [--base main] [--keep-going] [--print]
//
// Each job runs in a fresh container of tools/ci-local/Dockerfile (Ubuntu 24.04, the pinned node, pnpm and Python),
// from a clone of this repository at the merge of HEAD into origin/<base>. Jobs that need no other job run at the same
// time, as on GitHub, and the first failure stops the rest (FD-015). It tests HEAD's commit, never uncommitted
// work: what is pushed is what CI sees. A pass is recorded in <git dir>/ci-local/<sha>.pass, which the pre-push hook
// accepts instead of running again. Needs Docker. Logs: <git dir>/ci-local/<sha>/<job>.log.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { planDependent, planJobs, pullRequestContext } from './plan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = '.github/workflows/ci.yml';

const git = (...args) => {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr.trim()}`);
  return r.stdout.trim();
};
const SLOWER = 3;

/** Minutes a job may run here: this machine is slower than GitHub's runner, so SLOWER times CI's own limit. */
export const localLimit = (job) => job.timeout * SLOWER;

/** Why a job that finished here could still time out on GitHub, or '' when it stayed inside CI's own limit. */
export const pastCiLimit = (job, seconds) =>
  seconds > job.timeout * 60 ? `; it ran past CI's ${job.timeout}-minute limit, which GitHub's faster runner may still meet` : '';
const docker = (args, opts = {}) => spawnSync('docker', args, { encoding: 'utf8', ...opts });

function ensureImage(pkg) {
  const node = pkg.devEngines.runtime.version;
  const pnpm = pkg.devEngines.packageManager.version;
  const dockerfile = readFileSync(path.join(ROOT, 'tools/ci-local/Dockerfile'), 'utf8');
  const tag = `brand-platform-ci-local:${createHash('sha256').update(`${dockerfile}\n${node}\n${pnpm}`).digest('hex').slice(0, 12)}`;
  if (docker(['image', 'inspect', tag]).status === 0) return tag;
  console.log(`ci-local: building ${tag} (node ${node}, pnpm ${pnpm}); the first build takes a few minutes`);
  const r = spawnSync('docker', ['build', '-t', tag, '--build-arg', `NODE_VERSION=${node}`, '--build-arg', `PNPM_VERSION=${pnpm}`, '-f', 'tools/ci-local/Dockerfile', 'tools/ci-local'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ci-local: the image did not build');
  return tag;
}

function pullRequestText(branch) {
  const gh = spawnSync('gh', ['pr', 'view', branch, '--json', 'title,body,state'], { cwd: ROOT, encoding: 'utf8' });
  if (gh.status === 0) {
    const pr = JSON.parse(gh.stdout);
    if (pr.state === 'OPEN') return { title: pr.title, body: pr.body };
  }
  return { title: git('log', '-1', '--format=%s'), body: git('log', '-1', '--format=%b') };
}

const STORE = '/home/runner/.local/share/pnpm';

/** The `docker run` arguments for one job. pnpm keeps its store on the checkout's filesystem unless told, which would
 * leave the cache volume empty and make every job download every package again. */
export function containerArgs({ name, net = [], gitDir, dir, image, jobId }) {
  return ['run', '--rm', '--name', name, ...net, '-v', `${gitDir}:/src.git:ro`, '-v', `${dir}:/ci:ro`,
    '-v', `brand-platform-ci-local-pnpm-store:${STORE}`, '-e', `pnpm_config_store_dir=${STORE}/store`, image, 'bash', `/ci/${jobId}.sh`];
}

const containerName = (dir, job) => `ci-local-${path.basename(dir)}-${job.id}`.slice(0, 60);

/**
 * Runs jobs at the same time and resolves to { <job id>: 'success' | 'failure' | 'cancelled' }. The first failure stops
 * the jobs still running, unless `keepGoing`; a stopped job is cancelled, whatever its exit status (FD-015).
 * `report` gets each job's own seconds, from its start.
 */
export async function runTogether(jobs, { start, stop, keepGoing = false, report = () => {}, now = Date.now }) {
  const results = {};
  const begun = {};
  const seconds = (job) => Math.round((now() - begun[job.id]) / 1000);
  await Promise.all(jobs.map(async (job) => {
    begun[job.id] = now();
    // a job that could not start failed, and the others stop as for any failure (FD-015)
    const outcome = await (async () => start(job))().catch((error) => ({ status: 1, note: error.message }));
    if (results[job.id]) return;
    results[job.id] = outcome.status === 0 ? 'success' : 'failure';
    report(job, results[job.id], { ...outcome, seconds: seconds(job) });
    if (outcome.status === 0 || keepGoing) return;
    for (const other of jobs.filter((j) => !results[j.id])) {
      results[other.id] = 'cancelled';
      report(other, 'cancelled', { seconds: seconds(other) });
      stop(other);
    }
  }));
  return results;
}

function runJob({ image, job, script, dir, gitDir, timeout }) {
  const name = containerName(dir, job);
  const scriptFile = path.join(dir, `${job.id}.sh`);
  writeFileSync(scriptFile, script);
  const net = [];
  const started = [];
  for (const s of job.services) {
    const sname = `${name}-${s.name}`;
    docker(['rm', '-f', sname]);
    const env = Object.entries(s.env).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
    if (docker(['image', 'inspect', s.image]).status !== 0) {
      const pull = docker(['pull', '-q', s.image]);
      if (pull.status !== 0) return Promise.resolve({ status: 1, note: `service ${s.name}: cannot pull ${s.image} (network or registry): ${pull.stderr.trim().split('\n').pop()}` });
    }
    const up = docker(['run', '-d', '--name', sname, ...env, s.image]);
    if (up.status !== 0) return Promise.resolve({ status: 1, note: `service ${s.name}: ${up.stderr.trim()}` });
    started.push(sname);
    net.push('--network', `container:${sname}`);
    for (let i = 0; s.health && i < 60; i++) {
      if (docker(['exec', sname, 'sh', '-c', s.health]).status === 0) break;
      spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},1000)']);
    }
  }
  const log = createWriteStream(path.join(dir, `${job.id}.log`));
  const args = containerArgs({ name, net, gitDir, dir, image, jobId: job.id });
  return new Promise((resolve) => {
    const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => docker(['kill', name]), timeout * 60_000);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => log.write(d));
    child.on('close', (status) => {
      clearTimeout(timer);
      log.end();
      for (const s of started) docker(['rm', '-f', s]);
      resolve({ status });
    });
  });
}

export async function main(argv) {
  const flag = (f) => argv.includes(f);
  const at = argv.indexOf('--base');
  const base = at >= 0 ? argv[at + 1] : 'main';
  const only = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--base');
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const workflow = YAML.parse(readFileSync(path.join(ROOT, WORKFLOW), 'utf8'));
  const head = git('rev-parse', 'HEAD');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  const gitDir = path.resolve(ROOT, git('rev-parse', '--git-common-dir'));
  const repo = { packageJson: pkg, files: { '.python-version': readFileSync(path.join(ROOT, '.python-version'), 'utf8') } };
  const { title, body } = pullRequestText(branch);
  const ref = `refs/ci-local/${head}`;
  const context = { ...pullRequestContext({ workflow: workflow.name, base, head: branch, title, body, baseSha: git('rev-parse', `origin/${base}`) }), __ref: ref };
  const jobs = planJobs(workflow, context, repo).filter((j) => !only.length || only.includes(j.id) || j.needs.length);
  if (flag('--print')) {
    for (const j of jobs) console.log(`### ${j.id}\n${j.script ?? '(skipped)'}`);
    return 0;
  }
  if (git('status', '--porcelain')) console.log('ci-local: uncommitted changes are not tested; CI sees only the commit');
  const image = ensureImage(pkg);
  const dir = path.join(gitDir, 'ci-local', head.slice(0, 12));
  mkdirSync(dir, { recursive: true });
  git('update-ref', ref, head);
  const results = {};
  try {
    const live = new Set();
    const start = (job) => {
      live.add(job.id);
      return runJob({ image, job, script: job.script, dir, gitDir, timeout: localLimit(job) }).finally(() => live.delete(job.id));
    };
    const report = (job, result, { status, note, seconds }) => {
      const slow = result === 'cancelled' ? '' : pastCiLimit(job, seconds);
      console.log(`ci-local: ${job.id} ... ${result} in ${seconds}s${note ? ` (${note})` : ''}${slow}${status ? `; log ${path.join(dir, `${job.id}.log`)}` : ''}`);
    };
    // again until the job ends: its container may not exist yet when the first removal runs (FD-015)
    const stop = (job) => {
      if (!live.has(job.id)) return;
      docker(['rm', '-f', containerName(dir, job)]);
      setTimeout(stop, 1000, job);
    };
    const keepGoing = flag('--keep-going');
    const first = jobs.filter((j) => !j.needs.length);
    for (const job of first.filter((j) => j.script === null)) {
      results[job.id] = 'skipped';
      console.log(`ci-local: ${job.id} skipped`);
    }
    const running = first.filter((j) => j.script !== null);
    console.log(`ci-local: running ${running.map((j) => j.id).join(', ')}`);
    Object.assign(results, await runTogether(running, { start, stop, keepGoing, report }));
    for (const job of jobs.filter((j) => j.needs.length)) {
      if (!keepGoing && Object.values(results).some((r) => r === 'failure')) break;
      if (only.length && !job.needs.every((n) => results[n])) continue;
      const script = planDependent(job, context, results, repo);
      if (script === null) results[job.id] = 'skipped';
      else Object.assign(results, await runTogether([{ ...job, script }], { start, stop, keepGoing, report }));
    }
  } finally {
    git('update-ref', '-d', ref);
  }
  const failed = Object.entries(results).filter(([, r]) => r === 'failure').map(([j]) => j);
  const complete = !only.length && jobs.every((j) => results[j.id]);
  if (!failed.length && complete) writeFileSync(path.join(gitDir, 'ci-local', `${head}.pass`), `${new Date().toISOString()}\n`);
  console.log(failed.length ? `ci-local: FAILED ${failed.join(', ')}` : complete ? `ci-local: all jobs passed for ${head.slice(0, 12)}` : 'ci-local: the jobs asked for passed');
  return failed.length ? 1 : 0;
}

/** Whether HEAD (or a commit) already passed a full local run. */
export function passed(sha, gitDir) {
  return existsSync(path.join(gitDir, 'ci-local', `${sha}.pass`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    console.error(error.message);
    process.exit(2);
  });
}
