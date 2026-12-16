// Which changed files need the founder's approval (ADR-0046 item 6). The pattern rules are GitHub's, the same as
// tools/check_codeowners_gates.py: a pattern with a leading or inner slash is anchored at the root, `*` stays in
// one directory, `**` crosses them, and a pattern also covers everything under a directory it names.
import { parse } from 'yaml';

/** A CODEOWNERS pattern as a regular expression over repository-relative paths. */
export function patternRegex(pattern) {
  const anchored = pattern.startsWith('/') || pattern.replace(/\/+$/, '').includes('/');
  const body = pattern.replace(/^\/+|\/+$/g, '');
  let out = '';
  for (let i = 0; i < body.length; ) {
    if (body.startsWith('**/', i)) {
      out += '(?:.*/)?';
      i += 3;
    } else if (body.startsWith('**', i)) {
      out += '.*';
      i += 2;
    } else if (body[i] === '*') {
      out += '[^/]*';
      i += 1;
    } else if (body[i] === '?') {
      out += '[^/]';
      i += 1;
    } else {
      out += body[i].replace(/[.+^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  const prefix = anchored || body.startsWith('**/') ? '' : '(?:.*/)?';
  return new RegExp(`^${prefix}${out}(?:/.*)?$`);
}

/** The patterns of every CODEOWNERS line that names an owner. */
export function ownedPatterns(codeowners) {
  return codeowners
    .split(/\r?\n/)
    .map((line) => line.split('#', 1)[0].trim().split(/\s+/))
    .filter((parts) => parts.length >= 2)
    .map((parts) => patternRegex(parts[0]));
}

export const isOwned = (patterns, file) => patterns.some((p) => p.test(file));

const TASKS = 'docs/product/tasks.yaml';
// generated from tasks.yaml; G-064 fails CI when they are not
const GENERATED = ['docs/product/TASKS.md', 'docs/process/current-status.md'];

/** True when the backlog differs only in this task's `status`. */
export function onlyStatusChanged(baseText, headText, taskId) {
  const base = parse(baseText);
  const head = parse(headText);
  const strip = (doc) =>
    JSON.stringify({ ...doc, tasks: (doc?.tasks ?? []).map((t) => (t.id === taskId ? { ...t, status: null } : t)) });
  return strip(base) === strip(head);
}

/**
 * The changed files that need the founder, under ADR-0046 item 6.
 * @param {{changed: string[], codeowners: string, taskId: string, tasksBase?: string, tasksHead?: string}} input
 */
export function founderFiles({ changed, codeowners, taskId, tasksBase, tasksHead }) {
  const patterns = ownedPatterns(codeowners);
  const statusOnly =
    changed.includes(TASKS) && tasksBase !== undefined && tasksHead !== undefined && onlyStatusChanged(tasksBase, tasksHead, taskId);
  return changed.filter((file) => {
    if (statusOnly && (file === TASKS || GENERATED.includes(file))) return false;
    return isOwned(patterns, file);
  });
}
