# Spec: Better Search demo clip (~17 s, silent)

## Strategy

- **Reader:** an Obsidian user who scrolls past a README, a forum showcase thread, r/ObsidianMD or X, usually with the sound off.
- **Problem:** core search and Omnisearch miss a note when you mistype a word or remember only part of a title.
- **Lead proof:** the typo `deep wrk` finds every note about deep work, grouped by note, with a preview.
- **One action:** install Better Search from Community plugins (end card: `mindfulapps.xyz/better-search`).
- **Uses:** README top GIF, forum showcase, native video on Reddit and X, newsletter pitches.

## Beat sheet

Times come from the recorder's marks (`assets/clips/search.json`); `scripts/build-clip.mjs` places the captions at them.

| Mark | Picture (real recording) | Caption / second line |
|---|---|---|
| `start` → `type` | A note open; ⌘P, "better search open", Enter | Better Search for Obsidian / Fast fuzzy search, VS Code-style |
| `type` → `browse` | Types `deep wrk`; 6 notes, grouped, preview right | Type with a typo / "deep wrk" still finds Deep Work |
| `browse` → `files` | Arrow down four lines; the preview follows | Every matching line, grouped by note / The preview follows you |
| `files` → `end` | Clicks Files, types `nvr splt` → Never Split the Difference | Files mode: a few letters are enough / "nvr splt" → Never Split the Difference |
| end card, 3.2 s | `#f6f6f4` ground | Better Search / Free in Obsidian's Community plugins / mindfulapps.xyz/better-search |

## Look

- 1920 × 1080, 30 fps. Caption band `#161616`, 180 px, at the top; the recording fills the 1920 × 900 below it (window 1280 × 600 CSS px, recorded at 2×, so Obsidian's text shows at 1.5×).
- Inter Variable: main line 700, 64 px, `#f4f4f4`; second line 500, 42 px, `#c4b9ff`. Accent `#7f6df2` (Obsidian's default accent) only on the end card's link.
- Default Obsidian theme, the made-up demo vault (`tests/demo-vault.mjs`). The pointer and the ⌘P hint are drawn by `tests/screencast.mjs`; nothing else is drawn over the app.

## Rules

- Every caption describes what the recording shows at that moment. No speed claim beyond the plugin's own "0.7 ms" counter, no Omnisearch comparison (it belongs on the comparison page, with the benchmark).
- The plugin's own ⌘⇧F key is off by default, so the clip opens it from the command palette.

## Rebuild

```bash
OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian npm run demo-clip   # repo root: new recording
node scripts/build-clip.mjs                                                                  # here: captions at the new marks
```

Then check, render to `out/better-search-demo.mp4` and make the GIF (commands in `REVIEW.md`).
