# Contributing

Thanks for helping improve Better Search.

## Development setup

Requirements:

- Node.js 22 or newer
- npm
- A separate Obsidian development vault

Install dependencies and run the checks:

```sh
npm ci
npm run check
```

`npm run check` runs unit tests (`vitest`), the production TypeScript + esbuild bundle, ESLint, and `validate-release.mjs`.

The build writes `main.js` to the repository root. Copy or symlink `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/better-search/`, reload Obsidian, and enable the plugin for manual testing.

## Pull requests

- Keep changes focused and describe user-visible behavior clearly.
- Add or update unit tests in `src/engine/` for scoring, query parsing, or matching changes.
- Run `npm run check` and `git diff --check` before opening a pull request.

## Releases

1. Bump the version in `manifest.json`, `package.json`, and `versions.json` (`npm run version`).
2. Commit the release changes and push a tag matching the version without a `v` prefix.
