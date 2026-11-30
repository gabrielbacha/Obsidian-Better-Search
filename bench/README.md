# Benchmark

Measures ranking quality and speed on real vaults. Query files hold private note names, so they stay outside this repo.

## Ranking and keystroke timing

```bash
BS_QUERIES=/path/to/queries.json npm run bench
```

The query file is a JSON array:

```json
[{ "vault": "/absolute/path/to/vault", "q": "obs se al", "t": "Obsidian search alternatives", "kind": "word prefixes" }]
```

- `t` is a substring of the target note's path.
- `kind` is a free label printed next to the query.

The output shows the target's rank in each mode, how many targets land in the top 3, and the Smart mode time per keystroke when each query is typed letter by letter.

## Per-mode timings

```bash
BS_VAULT=/path/to/vault npm run bench:profile
```

`BS_PROFILE` takes comma-separated queries to time instead of the defaults.

## Models

`models/` has the models used to compare engines before this plugin was built: Obsidian core search, Omnisearch (MiniSearch), Another Quick Switcher grep, VS Code find in files and quick open, a Rust model of Lemons Search, and the first fusion prototype. They are kept as a record of that comparison, not as part of the build: they ran from a scratch folder and need `minisearch`, `rg`, a `queries.json` beside the script and a Rust build of `lemons-model.rs`.
