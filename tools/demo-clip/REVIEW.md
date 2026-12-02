# Review: Better Search demo clip (2 December 2026)

17.1 s, 1920 × 1080, 30 fps, silent. `out/better-search-demo.mp4` (1.7 MB) and `out/better-search-demo.gif` (960 px, 12 fps, 1.3 MB; copied to the repo root as `demo.gif` for the README). `out/` is not in git.

## How it was made

- `npm run demo-clip` (repo root) started the installed Obsidian hidden, with a throwaway profile and the made-up demo vault, loaded the freshly built plugin (SHA-256 of `main.js`, `manifest.json` and `styles.css` checked against the build), and recorded the window through the DevTools screencast. No visible window, no system pointer, no person.
- The run printed `Files mode results start with: Never Split the Difference by Chris Voss`, so the last shot's claim is what the plugin returned.

## What was measured

- `hyperframes check --json`: 0 errors. 2 warnings, both accepted: `film_silent` (the clip is silent by design: feeds autoplay muted) and `timeline_track_too_dense` (four caption groups in one file).
- Snapshots at every beat and a 1 fps contact sheet of the rendered MP4: each caption lands with the action it names; no clipped text; the pointer stays off the results until it clicks Files.
- 390 px phone width: every caption is readable. Obsidian's own text (result lines, preview) is not readable at that width; the captions carry the meaning there.

## What nobody checked

- Nobody watched it at full speed with human eyes.
- How the GIF looks on the Obsidian community listing page (it reads the README; relative image paths already work there for the screenshots).

## Commands

```bash
node scripts/build-clip.mjs
npx hyperframes check --json
npx hyperframes render -q delivery --video-frame-format png -o out/better-search-demo.mp4
ffmpeg -y -i out/better-search-demo.mp4 -vf "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle" -loop 0 out/better-search-demo.gif
```

(`npx hyperframes` here means the hyperframes skill's launcher.)
