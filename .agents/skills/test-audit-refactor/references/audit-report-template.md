# Audit report template

Copy this shape for each audit. Keep it to facts a reviewer can check.

```
# Test audit: <scope> (<date>)

Commands run: <exact commands and exit codes>
Scope: <N files, M tests>

## Mechanical findings (tools/check-test-quality.mjs)
| Rule | Count | Files | Worst file |

## Reviewed findings
For each file read in full:
- File: <path>
  - Protects: <behaviour in one sentence>
  - Smells: <names from references/anti-patterns.md, with line numbers>
  - Would miss: <a realistic bug the test does not catch>
  - Would break on: <a behaviour-preserving refactor that fails it>
  - Verdict: keep | fix | move | delete, and the first change to make

## Ranked work list
1. <file>: <change>. Value: <why first>. Effort: S/M/L.

## Not examined
<what was not read, and why>
```
