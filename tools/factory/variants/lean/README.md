# Lean prompts (benchmark variant `lean-prompts`)

The `lean-prompts` variant in `tools/factory/bench-variants.yaml` replaces the factory's worker prompts with these. Each one gives the goal, the hard limits and the output contract. It drops the lists of which skill to load when, because skills load by their own descriptions. It also drops steps a capable model takes anyway. If the benchmark shows equal correctness at a lower cost, these files replace `factory/workers/*/worker.md` (factory/DECISIONS.md FD-004).
