#!/usr/bin/env node
// Claude Code SessionStart hook (.claude/settings.json): prints the generated project status, so each session
// starts knowing the stage, what is in progress and the next ready task instead of rediscovering them. Claude
// Code adds a SessionStart hook's standard output to the session's context. It prints nothing, and never fails
// the session, when the status file is missing.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATUS = 'docs/process/current-status.md';

/** The context a session starts with: the status file without its generated-file comment. */
export function sessionContext(statusText) {
  if (!statusText) return '';
  const body = statusText.replace(/^<!--[\s\S]*?-->\s*/, '').trim();
  return `Project status (${STATUS}, generated from docs/product/tasks.yaml):\n\n${body}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = path.join(ROOT, STATUS);
  process.stdout.write(sessionContext(existsSync(file) ? readFileSync(file, 'utf8') : ''));
}
