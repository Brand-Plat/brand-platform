#!/usr/bin/env node
// `pnpm ci:local`: runs .github/workflows/ci.yml on this machine, as it would run on a pull request from the current
// branch into main, so a push is never the first time CI sees a change (factory/DECISIONS.md FD-004).
//
//   pnpm ci:local [job ...] [--base main] [--keep-going] [--print]
//
// Each job runs in a fresh container of tools/ci-local/Dockerfile (Ubuntu 24.04, the pinned node, pnpm and Python),
// from a clone of this repository at the merge of HEAD into origin/<base>. It tests HEAD's commit, never uncommitted
// work: what is pushed is what CI sees. A pass is recorded in <git dir>/ci-local/<sha>.pass, which the pre-push hook
// accepts instead of running again. CI_LOCAL_PR_TEXT names a JSON file with the pull request's { title, body } when it
// is not open yet; otherwise the open pull request's are read, or the last commit's message. Needs Docker. Logs: <git dir>/ci-local/<sha>/<job>.log.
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

/** The build arguments of tools/ci-local/Dockerfile: the versions package.json pins (T0-148). */
export function buildArgs(pkg) {
  const versions = {
    NODE_VERSION: pkg.devEngines.runtime.version,
    PNPM_VERSION: pkg.devEngines.packageManager.version,
    PLAYWRIGHT_VERSION: pkg.devDependencies['@playwright/test'],
  };
  return Object.entries(versions).flatMap(([name, version]) => ['--build-arg', `${name}=${version}`]);
}

/** The image's name, which changes with everything the image is built from, so an old image is never reused (T0-148). */
export function imageTag(dockerfile, args) {
  return `brand-platform-ci-local:${createHash('sha256').update(JSON.stringify([dockerfile, ...args])).digest('hex').slice(0, 12)}`;
}

function ensureImage(pkg) {
  const args = buildArgs(pkg);
  const tag = imageTag(readFileSync(path.join(ROOT, 'tools/ci-local/Dockerfile'), 'utf8'), args);
  if (docker(['image', 'inspect', tag]).status === 0) return tag;
  console.log(`ci-local: building ${tag} (${args.filter((arg) => arg !== '--build-arg').join(', ')}); the first build takes a few minutes`);
  const r = spawnSync('docker', ['build', '-t', tag, ...args, '-f', 'tools/ci-local/Dockerfile', 'tools/ci-local'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ci-local: the image did not build');
  return tag;
}

/**
 * The title and body CI's pull-request job is given. The factory's publish stage names a file with the text it is about
 * to send (CI_LOCAL_PR_TEXT): until the first push there is no pull request to read it from, and the last commit's
 * message is not it (FD-018).
 */
export function pullRequestText(branch, prepared = process.env.CI_LOCAL_PR_TEXT) {
  if (prepared) {
    const { title, body } = JSON.parse(readFileSync(prepared, 'utf8'));
    return { title, body };
  }
  const gh = spawnSync('gh', ['pr', 'view', branch, '--json', 'title,body,state'], { cwd: ROOT, encoding: 'utf8' });
  if (gh.status === 0) {
    const pr = JSON.parse(gh.stdout);
    if (pr.state === 'OPEN') return { title: pr.title, body: pr.body };
  }
  return { title: git('log', '-1', '--format=%s'), body: git('log', '-1', '--format=%b') };
}

const STORE = '/home/runner/.local/share/pnpm';
const CACHE = `brand-platform-ci-local-pnpm-store:${STORE}`;
const WHEELS = `${STORE}/pip-wheels`;
const BROWSERS = `${STORE}/playwright`;
const SOCKET = '/var/run/docker.sock';
export const REQUIREMENTS = 'tools/requirements.txt';

/** The `docker run` arguments that put every package of <dir>/requirements.txt in the cache volume. It asks PyPI only
 * when one is missing, for two minutes at most (FD-015). */
export function wheelArgs({ name, dir, image }) {
  const download = `pip download -q --disable-pip-version-check --find-links ${WHEELS} -d ${WHEELS} -r /ci/requirements.txt`;
  return ['run', '--rm', '--name', name, '-v', `${dir}:/ci:ro`, '-v', CACHE, image, 'bash', '-c',
    `mkdir -p ${WHEELS} && { ${download} --no-index 2>/dev/null || timeout 120 ${download}; }`];
}

/** Keeps the packages the jobs will install, and tells whether they are all there. `requirements` gives the text of the
 * file the jobs see. A failure is reported and leaves each job to download them, as on GitHub (FD-015). */
export function keepWheels({ name, dir, image, requirements }, { run = docker, write = writeFileSync, log = console.log } = {}) {
  try {
    write(path.join(dir, 'requirements.txt'), `${requirements()}\n`);
    const r = run(wheelArgs({ name, dir, image }));
    if (r.status === 0) return true;
    throw new Error(r.stderr?.trim() || `docker exited with ${r.status}`);
  } catch (error) {
    log(`ci-local: could not keep the Python packages, so each job downloads them: ${error.message.split('\n').pop()}`);
    return false;
  }
}

/** The `docker run` arguments for one job. pnpm keeps its store on the checkout's filesystem unless told, which would
 * leave the cache volume empty and make every job download every package again. Its cache folder holds what the registry
 * says about each package and that this lockfile passed the supply-chain rules, which a job otherwise asks and checks
 * again (https://pnpm.io/continuous-integration, FD-022); GitHub's jobs start without it, so they still check. With
 * `wheels`, pip installs the kept packages and never asks PyPI: it would prefer PyPI's file, and fail when that download
 * does (FD-015). `dockerGroup`,
 * the group that owns Docker's socket, gives the job this machine's Docker; the containers it starts are its neighbours,
 * which it reaches through the host (T0-148). */
export function containerArgs({ name, net = [], gitDir, dir, image, jobId, wheels = false, dockerGroup }) {
  const pip = wheels ? ['-e', 'PIP_NO_INDEX=1', '-e', `PIP_FIND_LINKS=${WHEELS}`] : [];
  const socket = dockerGroup === undefined ? [] : ['-v', `${SOCKET}:${SOCKET}`, '--group-add', dockerGroup,
    '--add-host', 'host.docker.internal:host-gateway', '-e', 'TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal'];
  return ['run', '--rm', '--name', name, ...net, '-v', `${gitDir}:/src.git:ro`, '-v', `${dir}:/ci:ro`,
    '-v', CACHE, '-e', `pnpm_config_store_dir=${STORE}/store`, '-e', `pnpm_config_cache_dir=${STORE}/cache`, '-e', `PLAYWRIGHT_BROWSERS_PATH=${BROWSERS}`, ...pip, ...socket, image, 'bash', `/ci/${jobId}.sh`];
}

/** The group that owns Docker's socket, as a container sees it (T0-148). */
function socketGroup(image) {
  const r = docker(['run', '--rm', '-v', `${SOCKET}:${SOCKET}`, image, 'stat', '-c', '%g', SOCKET]);
  if (r.status !== 0) throw new Error(`ci-local: cannot read the group of ${SOCKET}: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

/** The `docker run` arguments of a planned job: only one that asks for Docker gets this machine's socket (T0-148). */
export function jobArgs({ job, image, ...rest }, readGroup = socketGroup) {
  return containerArgs({ ...rest, image, jobId: job.id, dockerGroup: job.docker ? readGroup(image) : undefined });
}

function runJob({ image, job, script, dir, gitDir, timeout, wheels }) {
  const name = `ci-local-${path.basename(dir)}-${job.id}`.slice(0, 60);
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
  const args = jobArgs({ job, name, net, gitDir, dir, image, wheels });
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
  // the jobs test the merge into origin/<base>, so its requirements are the ones to keep (FD-015)
  const requirements = () => git('show', `${git('merge-tree', '--write-tree', `origin/${base}`, head)}:${REQUIREMENTS}`);
  const wheels = keepWheels({ name: `ci-local-${head.slice(0, 12)}-wheels`, dir, image, requirements });
  git('update-ref', ref, head);
  const results = {};
  try {
    for (const job of jobs) {
      const script = job.needs.length ? planDependent(job, context, results, repo) : job.script;
      if (script === null) {
        results[job.id] = 'skipped';
        console.log(`ci-local: ${job.id} skipped`);
        continue;
      }
      if (job.needs.length && only.length && !job.needs.every((n) => results[n])) continue;
      const started = Date.now();
      process.stdout.write(`ci-local: ${job.id} ... `);
      const { status, note } = await runJob({ image, job, script, dir, gitDir, timeout: localLimit(job), wheels });
      results[job.id] = status === 0 ? 'success' : 'failure';
      const seconds = Math.round((Date.now() - started) / 1000);
      const slow = pastCiLimit(job, seconds);
      console.log(`${results[job.id]} in ${seconds}s${note ? ` (${note})` : ''}${slow}${status ? `; log ${path.join(dir, `${job.id}.log`)}` : ''}`);
      if (status && !flag('--keep-going')) break;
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
