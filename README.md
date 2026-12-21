# Better Search

Fast fuzzy search for Obsidian notes, file names and content, VS Code-style. Typo-tolerant, word-prefix, exact and regex modes, results grouped by note with a live preview. An Omnisearch alternative that works like a quick switcher and find in files in one place.

<div align="center">
  <h3>Made by <a href="https://www.gabrielbacha.com/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_header">Gabriel Bacha</a> at <a href="https://mindfulapps.xyz/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_header">Mindful Apps</a></h3>
  <p>
    <a href="https://mindfulapps.xyz/better-search/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_header"><strong>Plugin page</strong></a>
    &nbsp;·&nbsp;
    <a href="https://community.obsidian.md/plugins/better-search"><strong>Obsidian Community</strong></a>
    &nbsp;·&nbsp;
    <a href="https://basestudio.dev/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_header"><strong>BaseStudio</strong></a>
    &nbsp;·&nbsp;
    <a href="https://mindfulapps.xyz/obsidian/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_header"><strong>More Obsidian plugins</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/gabrielbacha/Obsidian-Better-Search/issues/new?template=feature_request.yml"><strong>Request a feature</strong></a>
  </p>
</div>

## Demo

![Better Search: open it from the command palette, type "deep wrk" and find every note about deep work, then find "Never Split the Difference" from "nvr splt" in Files mode](demo.gif)

## Screenshots

![Better Search pop-up: a typo query finds every note about deep work, with matching lines and a preview](Screenshot1.png)

![Better Search side panel next to the file explorer, with the preview below the results](Screenshot2.png)

## Features

- One search box for titles, aliases, folders and note text, ranked together.
- Finds notes from typos (`conecpt` → "concept"), scattered letters (`nvr splt` → "Never split the difference") and word starts (`obs se al` → "Obsidian search alternatives research").
- Results grouped by note: highlighted title, folder, match count, and the matching lines with a heading breadcrumb.
- Live preview of the match, rendered by Obsidian's own Markdown renderer, with the line marked.
- A pop-up and a side panel tab next to Files, Search and Bookmarks, sharing one index.
- Results update on every keystroke; the index lives in a background worker, so typing never waits.
- Optional Cmd/Ctrl+Shift+F in place of Obsidian's search, per vault.
- A side-by-side comparison with Omnisearch, when Omnisearch is installed.

## Search modes

| Mode | What it matches | Example |
| --- | --- | --- |
| **Smart** (default) | Titles, word starts and note text together. Title hits weigh more, and notes that use the exact phrase more often rank higher. | `tactical empathy` |
| **Exact** | The literal text, like find in files. | `accusation audit` |
| **Files** | File names, aliases and folders, scored like VS Code's Cmd+P. Letters only need to appear in order. | `nvr splt` |
| **Content** | Note text, tolerant of typos and partial words, with a bonus when the words are close together. | `hedgehog conecpt` |
| **Word prefixes** | Each word you type starts a word in a title or line, in order. | `obs se al` |
| **Regex** | A JavaScript regular expression, line by line. | `fly\w+ builds` |

Match case, whole word and the current-folder scope are toggles in every mode. A fourth toggle searches only the folder you focused with [Folder Toolkit](https://mindfulapps.xyz/folder-toolkit/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_focus_toggle), a companion plugin; its ⓘ button explains it and offers to install Folder Toolkit when it is missing. A query also understands `path:`, `tag:`, `ext:`, `-exclude`, `"exact phrase"`, `/regex/`, and the mode prefixes `s:` `e:` `f:` `c:` `w:` `r:`.

## Usage

Open the pop-up from the ribbon icon or **Better Search: Open search**. Open the side panel from its tab in the left sidebar or **Better Search: Open search in the side panel**.

A click on a result selects it and shows it in the preview. A double-click, the ↗ button at the end of the row, or Enter opens the note at that line with the match highlighted. Cmd/Ctrl+click, a middle-click or Cmd/Ctrl+Enter opens it in a background tab and keeps the search open, so you can open several results in a row, as in a browser. Shift+click opens it in a split.

When the pop-up closes, it keeps your search for a minute: opening it again within that minute brings back the same query, mode, options and selected result. After a minute, or if you cleared the search box before closing, it opens empty.

| Key | Action |
| --- | --- |
| ↑ ↓ | Move by result line |
| Cmd/Ctrl + ↑ ↓ | Jump by note |
| Enter | Open the note at the line |
| Cmd/Ctrl + Enter | Open in a background tab and keep the search open |
| Shift + Enter | Open in a split |
| Alt + Enter | Insert a link to the note |
| Tab, Shift + Tab | Next or previous mode |
| Cmd/Ctrl + 1–6 | Smart, Exact, Files, Content, Word prefixes, Regex (each mode button in the pop-up shows its key) |
| Alt + C, Alt + W | Match case, whole word |

Commands:

- **Open search** (pop-up)
- **Open search in the side panel**
- **Search for the selected text**
- **Search file names**
- **Search note content**
- **Compare with Omnisearch** (only when Omnisearch is installed): both result lists side by side, each note marked with its rank in the other list.

No default hotkeys are assigned. In **Settings → Better Search → Cmd/Ctrl+Shift+F**, the key can open the Better Search pop-up or side panel instead of Obsidian's search. The setting applies only to the vault where it is set and leaves Obsidian's hotkey file unchanged.

## Settings

- Default mode
- Cmd/Ctrl+Shift+F: Obsidian's search, the pop-up, or the side panel
- Number of notes shown and matching lines per note
- Preview in the pop-up and in the side panel
- Recent searches, with a button to clear them
- Lower-priority folders: one folder per line. Their notes still appear, after every other result. A search with `path:` inside one of them ranks it normally.

Files in **Settings → Files and links → Excluded files** are left out of the index. Use that to hide a folder from search completely.

## Performance

Notes, canvases and bases are searched by name and text: a canvas by its text cards and the labels of groups and arrows, a base by its YAML, so view names and filters are found. PDFs, images and other attachments are found by name. They stay out of plain searches unless the query names their type: `ext:pdf` lists every PDF in the vault, newest first, `invoice ext:pdf` finds PDFs named like "invoice", and `ext:png,jpg` or `*.png` work too. The setting **Attachments in every search** includes them in all searches.

The index is built from the vault's files when Obsidian starts and kept current on edit, rename and delete. On a vault of about 400 notes, indexing takes about half a second and a search takes a few milliseconds per keystroke.

## Installation

### Community plugins

Install **Better Search** from **Settings → Community plugins → Browse**, or open its [Obsidian Community page](https://community.obsidian.md/plugins/better-search).

### Manual installation

Copy `main.js`, `manifest.json`, and `styles.css` into:

```text
<vault>/.obsidian/plugins/better-search/
```

Reload Obsidian and enable **Better Search**.

## Privacy

- No telemetry or analytics.
- No network requests.
- No remote code loading.
- Better Search reads the vault's notes, canvases and bases, and the names of other files, to build its index in memory. It writes nothing to notes. Its settings and recent searches are stored in the plugin's `data.json`.
- **Compare with Omnisearch** calls Omnisearch's public API inside Obsidian; nothing leaves the device.

## Development

Requirements: Node.js 18 or newer and npm.

```bash
npm install
npm run check
```

`npm run check` runs the unit tests, build, lint and release validation. The production release consists of `main.js`, `manifest.json`, and `styles.css`.

`npm run test:obsidian` tests the installed desktop app in an isolated temporary vault. Set `OBSIDIAN_EXECUTABLE` to its executable (on Linux the binary itself, such as `/opt/Obsidian/obsidian`, not a launcher script). It types queries in every mode, checks ranking, highlights, the preview, opening at a line, mouse selection, Cmd/Ctrl+click, middle-click and Cmd/Ctrl+Enter into a background tab with the search kept open, the search coming back within a minute of closing, the footer staying inside the pop-up with a full result list, Cmd/Ctrl+Shift+F and the side panel, and measures the time per keystroke. `BS_FIXTURE_VAULT` copies the notes of a real vault, read only, into the test vault, with `BS_SCENARIOS` naming matching scenarios. On macOS the app starts hidden; set `BETTER_SEARCH_TEST_VISIBLE=1` to show it.

`node tests/compare-omnisearch.mjs` runs a query file against Better Search and the installed Omnisearch plugin in the same isolated setup. `bench/README.md` explains the ranking benchmark.

## License and acknowledgements

Better Search is licensed under the [MIT License](LICENSE).

The Files mode scorer is adapted from Visual Studio Code's quick-open scorer (MIT License, Copyright (c) Microsoft Corporation). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## More Obsidian tools by Gabriel Bacha

- **[Bases Visuals](https://mindfulapps.xyz/bases-visuals/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Notion-style pill colors, conditional formatting, and reusable layouts for Obsidian Bases.
- **[Folder Toolkit](https://mindfulapps.xyz/folder-toolkit/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Folder and note colors, cascading subtree borders, hiding, and temporary Focus Mode.
- **[Prose Toolkit](https://mindfulapps.xyz/prose-toolkit/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Sentence-level navigation, formatting, and Markdown highlight extraction.
- **[Section Variants](https://mindfulapps.xyz/section-variants/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Switch and compare parallel versions of Markdown sections inside one note.
- **[Run in Background](https://mindfulapps.xyz/run-in-background/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Keep desktop Obsidian vaults in the background or system tray so Sync continues.
- **[Trash Explorer for Sync](https://mindfulapps.xyz/trash-explorer-for-sync/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Search, filter, preview, and restore files deleted through Obsidian Sync.
- **[Lucy Theme](https://mindfulapps.xyz/lucy/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Clean, Notion-inspired writing theme for Obsidian, Typora, and Zed.
- **[BaseStudio](https://basestudio.dev/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Local database app (tables, boards, calendars, timelines, CLI & MCP) built on Obsidian Bases and plain Markdown.
- **[Skillroom](https://mindfulapps.xyz/skillroom/?utm_source=obsidian_community&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_readme_crosslink)** — Free desktop app that switches your Claude Code, Codex and Antigravity skills by task in one click, shows what each skill costs, and can undo any change.

> **Settings links disclosure:** This plugin's Settings tab includes static links to Gabriel Bacha's other Obsidian tools, BaseStudio, and GitHub. No network requests, remote ads, or telemetry are used.

---

<div align="center">
  <h3>Made by <a href="https://www.gabrielbacha.com/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_footer">Gabriel Bacha</a> at <a href="https://mindfulapps.xyz/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_footer">Mindful Apps</a></h3>
  <p>
    <a href="https://mindfulapps.xyz/better-search/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_footer"><strong>Plugin page</strong></a>
    &nbsp;·&nbsp;
    <a href="https://community.obsidian.md/plugins/better-search"><strong>Obsidian Community</strong></a>
    &nbsp;·&nbsp;
    <a href="https://basestudio.dev/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_footer"><strong>BaseStudio</strong></a>
    &nbsp;·&nbsp;
    <a href="https://mindfulapps.xyz/obsidian/?utm_source=obsidian_community&amp;utm_medium=referral&amp;utm_campaign=obsidian_assets&amp;utm_content=better_search_readme_footer"><strong>More Obsidian plugins</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/gabrielbacha/Obsidian-Better-Search/issues/new?template=feature_request.yml"><strong>Request a feature</strong></a>
  </p>
</div>
