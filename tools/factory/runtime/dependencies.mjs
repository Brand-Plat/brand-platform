// Which dependency updates the factory reviews however small the change is (docs/process/ENGINEERING_WORKFLOW.md
// section 4, factory/DECISIONS.md item 5): a new major of a runtime dependency, any change in a strict-zone package, and
// a workspace setting that can change either. Whatever cannot be read asks for a review.
import YAML from 'yaml';
import { strictZone } from '../../lint/eslint.strict.mjs';

const MANIFEST = /^((?:apps|packages)\/[^/]+)\/package\.json$/;
const WORKSPACE = 'pnpm-workspace.yaml';
/** The settings that change a version no manifest shows (https://pnpm.io/catalogs, https://pnpm.io/settings/dependency-resolution). */
const VERSION_SETTINGS = ['catalog', 'catalogs', 'overrides', 'packageExtensions'];
const RUNTIME = ['dependencies', 'optionalDependencies'];
const ALL = [...RUNTIME, 'peerDependencies', 'devDependencies'];

/** The workspace packages that hold strict-zone code (ADR-0031), apps/server among them: its manifest does not say which module uses what. */
export const STRICT_PACKAGES = new Set(strictZone.map((glob) => glob.split('/').slice(0, 2).join('/')));

/**
 * The part of a version whose change may break callers: the major, or 0.minor before 1.0 (FD-001 item 5). An alias keeps
 * the name it points to. A version that cannot be read is returned whole, so any change to it counts.
 */
function breaking(spec) {
  const [, alias = '', version] = String(spec).match(/^(npm:.+@)?(.*)$/);
  const [, major, minor] = version.match(/^[~^]?(\d+)\.(\d+)\.\d+(?:[-+][\w.+-]+)?$/) ?? [];
  if (major === undefined) return spec;
  return `${alias}${major === '0' ? `0.${minor}` : major}`;
}

function parsed(file, text) {
  const value = file === WORKSPACE ? YAML.parse(text) : JSON.parse(text);
  if (value === null || typeof value !== 'object') throw new TypeError(`${file} holds no settings`);
  return value;
}

/** The updates in one changed file that need a review, as text for people; empty when none does. A missing file is undefined. */
export function updatesToReview({ file, before = '{}', after = '{}' }) {
  let was;
  let is;
  try {
    was = parsed(file, before);
    is = parsed(file, after);
  } catch {
    return [`unreadable ${file}`];
  }
  if (file === WORKSPACE) return VERSION_SETTINGS.filter((name) => JSON.stringify(was[name]) !== JSON.stringify(is[name])).map((name) => `${name} in ${file}`);
  const strict = STRICT_PACKAGES.has(file.match(MANIFEST)?.[1]);
  const listed = (manifest) => Object.fromEntries((strict ? ALL : RUNTIME).flatMap((field) => Object.entries(manifest[field] ?? {}).map(([name, version]) => [strict ? `${name} (${field})` : name, version])));
  const [old, now] = [listed(was), listed(is)];
  return [...new Set([...Object.keys(old), ...Object.keys(now)])]
    .filter((name) => (strict ? old[name] !== now[name] : name in old && name in now && breaking(old[name]) !== breaking(now[name])))
    .map((name) => `${name} ${old[name] ?? 'absent'} to ${now[name] ?? 'absent'} in ${file}`);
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
  const changed = files.filter((f) => MANIFEST.test(f) || f === WORKSPACE);
  if (!changed.length) return [];
  const base = await sys.run('git', ['merge-base', 'origin/main', 'HEAD'], { cwd });
  if (base.code !== 0) return ['unknown (git merge-base failed)'];
  const found = [];
  for (const file of changed) {
    try {
      found.push(...updatesToReview({ file, before: await textAt(sys, cwd, base.stdout.trim(), file), after: await textAt(sys, cwd, 'HEAD', file) }));
    } catch (e) {
      found.push(`unknown in ${file} (${e.message})`);
    }
  }
  return found;
}
