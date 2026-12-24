// Which dependency updates the factory reviews however small the change is (docs/process/ENGINEERING_WORKFLOW.md
// section 4, factory/DECISIONS.md item 5): a new major of a runtime dependency, any change in a strict-zone package, and
// anything that changes a dependency behind the manifests. Whatever cannot be read asks for a review.
import YAML from 'yaml';
import { strictZone } from '../../lint/eslint.strict.mjs';
import { plain } from './harness.mjs';
import { StopRequested } from './processes.mjs';

const MANIFEST = /^((?:apps|packages)\/[^/]+)\/package\.json$/;
const LOCKFILE = 'pnpm-lock.yaml';
/**
 * Where the lockfile records what changes a dependency behind the manifests: overrides, catalogues, a hash of each patch
 * (https://pnpm.io/cli/patch) and of an install hook (https://pnpm.io/pnpmfile). A frozen install, which CI runs, refuses
 * a lockfile that does not match them. The hash leaves out a file that the hook loads, so pnpm-workspace.yaml turns hooks
 * off (docs/security/SUPPLY_CHAIN.md section 2).
 */
const BEHIND_MANIFESTS = ['overrides', 'catalogs', 'patchedDependencies', 'packageExtensionsChecksum', 'pnpmfileChecksum', 'ignoredOptionalDependencies'];
const RUNTIME = ['dependencies', 'optionalDependencies'];
const ALL = [...RUNTIME, 'peerDependencies', 'devDependencies'];

/** The workspace packages that hold strict-zone code (ADR-0031), apps/server among them: its manifest does not say which module uses what. */
export const STRICT_PACKAGES = new Set(strictZone.map((glob) => glob.split('/').slice(0, 2).join('/')));

/**
 * The part of a version whose change may break callers: the major, or 0.minor before 1.0 (FD-001 item 5). An alias keeps
 * the name it points to. A version that cannot be read is returned whole, so any change to it counts.
 */
function breaking(spec) {
  const [, alias = '', version] = String(spec).match(/^(npm:.+@)?(.*)$/s);
  const [, major, minor] = version.match(/^[~^]?(\d+)\.(\d+)\.\d+(?:[-+][\w.+-]+)?$/) ?? [];
  if (major === undefined) return spec;
  return `${alias}${major === '0' ? `0.${minor}` : major}`;
}

function objectIn(value) {
  if (value === null || typeof value !== 'object') throw new TypeError('not an object');
  return value;
}

const manifestOf = (text) => objectIn(JSON.parse(text));

function lockedBehind(text) {
  const documents = YAML.parseAllDocuments(text).map((d) => {
    if (d.errors.length) throw d.errors[0];
    return objectIn(d.toJS());
  });
  if (!documents.length) throw new TypeError('an empty lockfile');
  return Object.fromEntries(BEHIND_MANIFESTS.map((name) => [name, JSON.stringify(documents.map((d) => d[name]).filter(Boolean))]));
}

/** The updates in one changed file that need a review, as text for people; empty when none does. A missing file is undefined. */
export function updatesToReview({ file, before = '{}', after = '{}' }) {
  const read = file === LOCKFILE ? lockedBehind : manifestOf;
  let was;
  let is;
  try {
    [was, is] = [read(before), read(after)];
  } catch {
    return [`unreadable ${plain(file)}`];
  }
  if (file === LOCKFILE) return BEHIND_MANIFESTS.filter((name) => was[name] !== is[name]).map((name) => `${name} in ${file}`);
  const strict = STRICT_PACKAGES.has(file.match(MANIFEST)?.[1]);
  const listed = (manifest, fields) => Object.fromEntries(fields.flatMap((field) => Object.entries(manifest[field] ?? {}).map(([name, version]) => [strict ? `${field}:${name}` : name, version])));
  // outside the strict zone, a development dependency that becomes a runtime one is an update of it (FD-001 item 5)
  const [old, now] = strict ? [listed(was, ALL), listed(is, ALL)] : [{ ...listed(was, ALL), ...listed(was, RUNTIME) }, listed(is, RUNTIME)];
  return [...new Set([...Object.keys(old), ...Object.keys(now)])]
    .filter((name) => (strict ? old[name] !== now[name] : name in old && name in now && breaking(old[name]) !== breaking(now[name])))
    .map((name) => `${plain(name)} ${plain(old[name] ?? 'absent')} to ${plain(now[name] ?? 'absent')} in ${plain(file)}`);
}

/** A file's text at a commit, or undefined when the commit does not have it. Throws when git cannot say (R-DESIGN-008). */
async function textAt(sys, cwd, ref, file) {
  const git = async (...args) => {
    const out = await sys.run('git', args, { cwd });
    if (out.code !== 0) throw new Error(`git ${args[0]} failed`);
    return out.stdout;
  };
  if (!(await git('ls-tree', '--name-only', ref, '--', file)).trim()) return undefined;
  return git('show', `${ref}:${file}`);
}

/** The same over a task branch's changed files, against the commit it started from. */
export async function dependencyUpdates(sys, cwd, files) {
  const changed = files.filter((f) => MANIFEST.test(f) || f === LOCKFILE);
  if (!changed.length) return [];
  const base = await sys.run('git', ['merge-base', 'origin/main', 'HEAD'], { cwd });
  if (base.code !== 0) return ['unknown (git merge-base failed)'];
  const found = [];
  for (const file of changed) {
    try {
      found.push(...updatesToReview({ file, before: await textAt(sys, cwd, base.stdout.trim(), file), after: await textAt(sys, cwd, 'HEAD', file) }));
    } catch (e) {
      if (e instanceof StopRequested) throw e;
      found.push(`unknown in ${plain(file)} (git could not read it)`);
    }
  }
  return found;
}
