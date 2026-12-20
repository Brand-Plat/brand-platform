# S-001 benchmark hand-off

The builder does not run docker (founder decision, 2026-12-20). The orchestrating session runs the commands below, in
this order, from the repository root of the S-001 worktree, on the reference machine with nothing else running. Each
`node` line is checked against the `command` field of the raw output it produced
(`spikes/s-001/bench/protocol.test.mjs`, AC-21), so run them exactly as written.

## Commands

```sh
node spikes/s-001/bench/run.mjs --build
node spikes/s-001/bench/run.mjs --smoke --arm a
node spikes/s-001/bench/run.mjs --smoke --arm b
node spikes/s-001/bench/max-search.mjs
git add spikes/s-001/bench/protocol.json spikes/s-001/evidence/max-search.json
git commit -m "test(spike): record the s-001 benchmark rate" -m "Not the builder's commit: run by the orchestrating session." -m "Task: S-001"
node spikes/s-001/bench/run.mjs --measured
node spikes/s-001/bench/probe.mjs --arm a
node spikes/s-001/bench/probe.mjs --arm b
node spikes/s-001/bench/machine.mjs
git add spikes/s-001/evidence/raw spikes/s-001/evidence/response-probe-arm-a.json spikes/s-001/evidence/response-probe-arm-b.json spikes/s-001/evidence/machine.json spikes/s-001/bench/HANDOFF-RESULTS.md
git commit -m "test(spike): record the s-001 benchmark output" -m "Not the builder's commit: run by the orchestrating session." -m "Task: S-001"
```

## What each step does, and when to stop

1. `run.mjs --build` builds both arms with tsc, stages each with `pnpm deploy --prod`, builds the images
   `s001-arm-a:spike` and `s001-arm-b:spike` from `node:26.15.0-slim`, pulls `grafana/k6:latest` and records its
   digest (every run uses that digest), creates the `s001-bench` network and writes the seeded catalogue. Its output is
   in `.tmp-s001/bench/` and is not committed.
2. The two smoke runs (about 10 s each, 50 requests per second) prove the pipeline. Their output stays in
   `.tmp-s001/bench/smoke/`. **If either exits non-zero, stop**: send its output back as the founder's answer, so the
   builder fixes it before any measured run.
3. `max-search.mjs` finds arm B's maximum (doubling from 250 per second, then bisection to within 5%; 30 s warm-up and
   60 s measured per step), writes `evidence/max-search.json` and sets `rate` in `protocol.json` to half of it,
   rounded down. **If it exits non-zero** (arm B cannot sustain 250 per second), stop and ask the founder.
4. Commit the rate before the first measured run. That commit may change nothing in `protocol.json` but `rate`.
5. `run.mjs --measured` runs A1 B1 A2 B2 … A5 B5. Before each run it samples the machine's background CPU and free
   memory for 10 s, then starts a fresh arm container (which resets the in-memory dataset). A failed run is recorded
   and the remaining runs go on; no run is repeated, and the script refuses to start if any raw output already exists.
6. The probes start each arm's measured image again and record the response-validation failure (AC-11).
7. `machine.mjs` records the machine. **If it exits non-zero** (fewer than 6 logical CPUs), still commit, and say so.
8. Before the last commit, write `spikes/s-001/bench/HANDOFF-RESULTS.md` with the date, and each command above with
   its exit code. Commit the raw output with the "Not the builder's commit" line.

Then answer the hand-off question, so that implement resumes, runs `summarize.mjs` and `judge.mjs`, and writes
`results.json` and `REPORT.md`.

## Raw output per run (AC-19)

`spikes/s-001/evidence/raw/<run id>/` holds only `metadata.json`, `summary.json` (k6's end-of-test summary),
`per-second.json` (per-second aggregates of the measured requests), `cgroup.json` (the arm's `cpu.stat` and
`memory.peak`, and k6's `cpu.stat`) and `container.log`. k6's per-request CSV is aggregated and deleted. At these
rates the arm's info-level request log runs to hundreds of megabytes, so `container.log` keeps every line except the
per-request `incoming request` and `request completed` lines, which it counts by level and status in a final
`s001LogSummary` line, together with the number of lines that held a `lat`, `lng`, `body` or `payload` field (which
must be 0).
