// Which changed files need the founder's approval (factory/DECISIONS.md item 8). The pattern rules are GitHub's, the same as
// tools/check_codeowners_gates.py: a pattern with a leading or inner slash is anchored at the root, `*` stays in
// one directory, `**` crosses them, and a pattern also covers everything under a directory it names.
// It imports nothing: it runs in the factory-merge job next to the founder's token (factory/DECISIONS.md).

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

/** The file of task `id` in the backlog, one file per task (factory/decisions/FD-013.md). */
export const taskFile = (id) => `docs/product/tasks/${id}.yaml`;

const STATUS = /^status: [a-z_]+\s*$/;

/**
 * True when a task file differs in one line only: its `status: <value>` line. It compares lines, not parsed YAML, so
 * it needs no parser; any other difference, a reformatting included, counts as a change. A `status:` line at the left
 * margin is a key of the task: a scalar's text is indented.
 */
export function onlyStatusChanged(baseText, headText) {
  const base = String(baseText).split('\n');
  const head = String(headText).split('\n');
  if (base.length !== head.length) return false;
  let changed = 0;
  for (let i = 0; i < head.length; i++) {
    if (base[i] === head[i]) continue;
    if (!STATUS.test(base[i]) || !STATUS.test(head[i])) return false;
    changed += 1;
  }
  return changed <= 1;
}

/**
 * The changed files that need the founder, under factory/DECISIONS.md item 8.
 * @param {{changed: string[], codeowners: string, taskId: string, tasksBase?: string, tasksHead?: string}} input
 */
export function founderFiles({ changed, codeowners, taskId, tasksBase, tasksHead }) {
  const patterns = ownedPatterns(codeowners);
  const own = taskFile(taskId);
  const statusOnly = changed.includes(own) && tasksBase !== undefined && tasksHead !== undefined && onlyStatusChanged(tasksBase, tasksHead);
  return changed.filter((file) => !(statusOnly && file === own) && isOwned(patterns, file));
}
