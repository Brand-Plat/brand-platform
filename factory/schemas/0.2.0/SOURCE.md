# Source

The other files here are copied unchanged from the Open Factory Spec, version 0.2.0:
https://github.com/warpdotdev/open-factory-spec at commit `131a6e04ef01` (2026-12-18), directory `schemas/`, and its `LICENSE`.
They are MIT licensed. Do not edit them: `tools/factory/validate.mjs` fails if a file's SHA-256 differs from the table
or a file is added or removed. A new spec version goes in a new directory (factory/DECISIONS.md).

The spec revised 0.2.0 in place at that commit, keeping the version number: it added `component-exports`, `import` and
`settings` for shared Factory components and changed five other schemas (T0-150). The copy before it was commit
`b1eb020dfc8d`. This runtime does not resolve shared Factory components, so the validator rejects them.

| File | SHA-256 |
|---|---|
| `automation.schema.json` | `89522fb0886861e26004b22a23eb92a5df3883c050ec94d7a5d8e8ac6ab27224` |
| `benchmark-suite.schema.json` | `e33fc1e0285d1647b41a851111d38237f71672ab731c2eb51afcabe297db8228` |
| `benchmark-task.schema.json` | `c1b4746c396abc77f00bf6d7065925dfc06b9d8b92fd3576c84de488ecd159c7` |
| `common.schema.json` | `e5cdc4afe10b01338bfb31b0d2f7479155bf660f2011f986f1b62698d7b7d9cb` |
| `component-exports.schema.json` | `6028d673a68baf7b094ebb4093516fd67f7aaad9bdd6fedba7e49a91ed1386f3` |
| `factory.schema.json` | `35a1481c3728e38fe1a992c96e1747617734665de0f481159f31d927e7d6566f` |
| `import.schema.json` | `fc3f08d0489bc09923f376a92c7d7dca3eaaa4fb6933662c8ef8fe4a6d6f0f63` |
| `LICENSE` | `b6686c85488c50963919885a98bb86ad7e10fe1b60139b98149fe9fad488c7c8` |
| `runner.schema.json` | `d6e20f9edf7118477a1fe29b2b6ae6e4a21b5f293a0730971a0a2c3cbd2ec606` |
| `scorer.schema.json` | `99743180322765fb29278197bbcdff00376142a76ac8073533a48824a05a42d4` |
| `settings.schema.json` | `e1271a89ae2987b39c3ad5d199d0fb9422afc1fbf031607c05d84255a787114e` |
| `webhook.schema.json` | `35e284d85deaa48c15f4c5a5063e1b3df1d5cfa52b3c14834f74b1fb8908b2bc` |
| `worker.schema.json` | `22eedc037b23962d0a9cba5c6f4808b8d9f225da9e639e05b8abc77bfe822739` |
