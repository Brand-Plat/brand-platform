#!/usr/bin/env node
// Keeps .agents/skills in step with .claude/skills (T0-027). `.claude/skills` is the source: Claude Code reads it
// directly, and other agents that follow the .agents convention read the mirror. Symlinked entries are third-party
// skills owned elsewhere and are not mirrored.
//
//   node tools/sync-agent-skills.mjs            copy every skill into .agents/skills and remove stale mirrored files
//   node tools/sync-agent-skills.mjs --check    exit 1 when the mirror differs from the source (G-060)
//
// Files are compared as text with line endings normalised, so a Windows checkout does not report false drift.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, "..");
const SOURCE = ".claude/skills";
const MIRROR = ".agents/skills";

const normalise = (buffer) => Buffer.from(buffer.toString("utf8").replaceAll("\r\n", "\n"), "utf8");

/** Lists the skill directories to mirror: real directories only, never symlinks. */
export function listSkills(root) {
  const base = path.join(root, SOURCE);
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((name) => {
      const stat = lstatSync(path.join(base, name));
      return stat.isDirectory() && !stat.isSymbolicLink();
    })
    .sort();
}

/** Lists every file under a directory as a sorted list of paths relative to it. */
function listFiles(directory) {
  if (!existsSync(directory)) return [];
  const found = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else found.push(path.relative(directory, full).replaceAll("\\", "/"));
    }
  };
  walk(directory);
  return found.sort();
}

/** Compares the mirror with the source and returns one message per difference. */
export function findDrift(root = DEFAULT_ROOT) {
  const drift = [];
  for (const skill of listSkills(root)) {
    const source = path.join(root, SOURCE, skill);
    const mirror = path.join(root, MIRROR, skill);
    const sourceFiles = listFiles(source);
    const mirrorFiles = new Set(listFiles(mirror));
    for (const file of sourceFiles) {
      if (!mirrorFiles.has(file)) {
        drift.push(`${MIRROR}/${skill}/${file}: missing from the mirror`);
        continue;
      }
      const same = normalise(readFileSync(path.join(source, file))).equals(
        normalise(readFileSync(path.join(mirror, file))),
      );
      if (!same) drift.push(`${MIRROR}/${skill}/${file}: differs from ${SOURCE}/${skill}/${file}`);
      mirrorFiles.delete(file);
    }
    for (const file of mirrorFiles) {
      drift.push(`${MIRROR}/${skill}/${file}: not in ${SOURCE}/${skill}`);
    }
  }
  return drift;
}

/** Copies every skill into the mirror, replacing what is there for that skill. */
export function writeMirror(root = DEFAULT_ROOT) {
  const skills = listSkills(root);
  for (const skill of skills) {
    const source = path.join(root, SOURCE, skill);
    const mirror = path.join(root, MIRROR, skill);
    rmSync(mirror, { recursive: true, force: true });
    for (const file of listFiles(source)) {
      const target = path.join(mirror, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, normalise(readFileSync(path.join(source, file))));
    }
  }
  return skills;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const drift = findDrift();
    if (drift.length > 0) {
      for (const line of drift) console.error(line);
      console.error("Run: node tools/sync-agent-skills.mjs");
      process.exit(1);
    }
    console.log(`sync-agent-skills: ok (${listSkills(DEFAULT_ROOT).length} skills mirrored)`);
  } else {
    const skills = writeMirror();
    console.log(`sync-agent-skills: wrote ${skills.length} skills to ${MIRROR}`);
  }
}
