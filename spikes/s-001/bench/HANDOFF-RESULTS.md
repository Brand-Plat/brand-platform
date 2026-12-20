# S-001 benchmark hand-off results

Run on 2026-12-20 by the orchestrating session, from the S-001 worktree root, with Chrome closed and the machine idle
(about 2% CPU before the measured runs). Each run's own background sample is in its raw output.

| Command | Exit code |
| --- | --- |
| `node spikes/s-001/bench/run.mjs --build` | 0 |
| `node spikes/s-001/bench/run.mjs --smoke --arm a` | 0 |
| `node spikes/s-001/bench/run.mjs --smoke --arm b` | 0 |
| `node spikes/s-001/bench/max-search.mjs` | 0 |
| `git commit` (rate, `ad3d6bf`) | 0 |
| `node spikes/s-001/bench/run.mjs --measured` | 0 |
| `node spikes/s-001/bench/probe.mjs --arm a` | 0 |
| `node spikes/s-001/bench/probe.mjs --arm b` | 0 |
| `node spikes/s-001/bench/machine.mjs` | 0 |

## Notes

- The first smoke attempts failed before any request was sent: Docker reported "Requested CPUs are not available -
  requested 2-5, available: 0-3", because the WSL 2 VM was limited to 4 processors. With the founder's approval the VM
  was raised to 8 processors (`.wslconfig`), WSL and Docker Desktop were restarted, `--build` was run again, and both
  smoke runs then passed. `machine.json` records `vmLogicalCpus: 8`. The limit goes back to 4 after the benchmark.
- In `max-search.mjs`, the 4000 per second step left the k6 container hung for about 13 minutes before Docker ended
  it ("error waiting for container: unexpected EOF"). That step failed either way, and every later step ran normally.
  Arm B's maximum was 2187 per second, so the measured rate is 1093 per second, committed in `ad3d6bf` before the first
  measured run.
- All 10 measured runs (A1 B1 … A5 B5) passed their run checks. No run was repeated. The largest raw file is under
  5 MB (the whole raw folder is about 744 KB).
