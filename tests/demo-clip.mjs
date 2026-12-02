// Record the Better Search demo clip from the made-up demo vault, in an isolated, hidden Obsidian.
//   OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian npm run demo-clip
// Writes tools/demo-clip/assets/clips/search.mp4 and search.json (the time of each shot).
// The HyperFrames project in tools/demo-clip places its captions at those marks.
import { launchObsidian } from './obsidian-harness.mjs';
import { DEMO_VAULT } from './demo-vault.mjs';
import { addOverlay, human, painted, pause, startScreencast } from './screencast.mjs';

// CSS pixels of the window. The film shows it 1920 × 900 under a 180 px caption band,
// so Obsidian's text is 1.5 times its size; recorded at 2× for sharp frames.
const WIDTH = 1280;
const HEIGHT = 600;
const SCALE = 2;
const OUT = 'tools/demo-clip/assets/clips/search.mp4';

const { page, close } = await launchObsidian({ files: DEMO_VAULT });
try {
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false });
	await page.evaluate(() => {
		window.activeWindow = window;
		window.activeDocument = document;
	});
	await page.waitForFunction(() => {
		const p = app.plugins.getPlugin('better-search');
		return p?.indexer.ready && p.client.indexed >= p.indexer.total;
	}, undefined, { timeout: 60000 });

	// A file explorer with folders, and a note open, as in a real vault.
	await page.evaluate(async () => {
		app.workspace.leftSplit.expand();
		const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
		if (explorer) app.workspace.revealLeaf(explorer);
		const leaf = app.workspace.getLeavesOfType('markdown')[0] ?? app.workspace.getLeaf(true);
		await leaf.openFile(app.vault.getAbstractFileByPath('Projects/Website redesign/Website redesign - plan.md'));
		app.workspace.setActiveLeaf(leaf, { focus: true });
	});
	await addOverlay(page);
	// The drawn pointer waits in the corner, off the results, until it clicks Files.
	const you = human(page, { x: WIDTH - 24, y: HEIGHT - 40 });
	await page.mouse.move(you.position.x, you.position.y);
	await pause(800);
	await painted(page);

	const film = await startScreencast(session, { width: WIDTH * SCALE, height: HEIGHT * SCALE });
	film.mark('start');
	await pause(1100);

	// 1. Open the pop-up from the command palette (its own Cmd+Shift+F key is off by default).
	film.mark('open');
	await you.press('Meta+KeyP', '⌘ P');
	await page.locator('.prompt-input').waitFor({ state: 'visible' });
	await pause(250);
	await you.type('better search open', 70);
	await pause(450);
	await page.keyboard.press('Enter');
	const input = page.locator('.bsearch-modal .bsearch-input');
	await input.waitFor({ state: 'visible' });
	await pause(500);

	// 2. A query with a typo: "wrk" for "work".
	film.mark('type');
	await you.type('deep wrk', 120);
	await painted(page);
	film.mark('results');
	await pause(1600);

	// 3. Move down the matching lines; the preview follows.
	film.mark('browse');
	for (let step = 0; step < 4; step++) {
		await you.press('ArrowDown');
		await pause(650);
	}
	await pause(500);

	// 4. Files mode, a few letters of a book title.
	film.mark('files');
	await you.click(page.locator('.bsearch-modal .bsearch-chip', { hasText: /^Files$/u }), { after: 300 });
	await input.focus();
	await page.keyboard.press('Meta+A');
	await you.type('nvr splt', 120);
	await painted(page);
	film.mark('found');
	await pause(2000);
	film.mark('end');

	const clip = await film.stop(OUT);
	console.log(`Wrote ${OUT}: ${clip.duration.toFixed(2)} s`, JSON.stringify(clip.marks));
	const found = await page.locator('.bsearch-modal .bsearch-results').first().innerText();
	console.log('Files mode results start with:', found.split('\n').slice(0, 2).join(' | '));
} finally {
	await close();
}
