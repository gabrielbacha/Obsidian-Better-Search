# Better Search for Obsidian

Fast fuzzy search for notes, file names and content, VS Code-style. Typo-tolerant, word-prefix, exact and regex modes, results grouped by note with live preview. An Omnisearch alternative that works like a quick switcher and find in files in one place.

## What it does

- **Smart** (default): ranks titles, word prefixes and note content together. Title hits weigh more, and a note that uses your exact phrase more often ranks higher.
- **Files**: titles, aliases and paths, scored like VS Code's Cmd+P. Letters only need to appear in order: `nvr splt` finds "Never split the difference".
- **Content**: full-text search over paragraphs, with typo tolerance (`conecpt` finds "concept") and a bonus when words appear close together.
- **Word prefixes**: each word you type is the start of a word in the title or line, in order: `obs se al` finds "Obsidian search alternatives research".
- **Exact**: the literal phrase.
- **Regex**: a JavaScript regular expression over each line.

Toggles for match case, whole word and the current folder work in every mode. The query also understands `path:`, `tag:`, `-exclude`, `"exact phrase"`, `/regex/`, and the mode prefixes `f:` `c:` `w:` `e:` `r:` `s:`.

## Results

Results are grouped by note: the title with matched letters highlighted, the folder, a match count, and the matching lines with a heading breadcrumb. The preview renders the section around the match with Obsidian's own renderer and marks the line. The pop-up shows the preview on the right; the side panel shows it below.

| Key | Action |
| --- | --- |
| ↑ ↓ | Move by result line |
| Cmd/Ctrl + ↑ ↓ | Jump by note |
| Enter | Open the note at the line, with the match highlighted |
| Cmd/Ctrl + Enter | Open in a new tab |
| Shift + Enter | Open in a split |
| Alt + Enter | Insert a link to the note |
| Tab, Shift + Tab | Next or previous mode |
| Cmd/Ctrl + 1–6 | Pick a mode |
| Alt + C, Alt + W | Match case, whole word |

## Commands

- Better Search: Open search (pop-up)
- Better Search: Open search in the side panel
- Better Search: Search for the selected text
- Better Search: Search file names
- Better Search: Search note content

Suggested hotkeys: Cmd+O for the pop-up, Cmd+Shift+F for the panel.

## How it works

The index is built in a Web Worker from the vault's Markdown files and kept up to date on edit, rename and delete. Searching never blocks typing. Files in Settings › Files and links › Excluded files are left out. On a vault of about 400 notes, indexing takes about half a second and a search takes a few milliseconds per keystroke.

## Development

```bash
npm install
npm run check
```

`npm run check` runs the unit tests, build, lint and release validation. `npm run test:obsidian` starts an isolated Obsidian against a throwaway vault and drives the UI; see `tests/obsidian-runtime.mjs`. `bench/README.md` explains the ranking benchmark.

The Files mode scorer is a port of VS Code's `fuzzyScorer.ts` (MIT, Microsoft Corporation).

## License

0BSD
