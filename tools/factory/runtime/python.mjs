import { existsSync } from 'node:fs';
import path from 'node:path';

export async function resolvePython(run, dirs) {
  for (const dir of dirs) for (const rel of ['.venv/Scripts/python.exe', '.venv/bin/python']) if (existsSync(path.join(dir, rel))) return path.join(dir, rel);
  for (const name of ['python3', 'python']) if ((await run(name, ['-I', '-c', 'import yaml'])).code === 0) return name;
  throw new Error('no Python with PyYAML: run `uv venv && uv pip install -r tools/requirements.txt` (README.md)');
}
