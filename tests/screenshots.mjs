// README and website screenshots from the made-up demo vault, in an isolated Obsidian.
//   OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian node tests/screenshots.mjs
// Writes Screenshot1.png (pop-up) and Screenshot2.png (side panel) to the repo root.
import { launchObsidian } from './obsidian-harness.mjs';
import { DEMO_VAULT } from './demo-vault.mjs';

const WIDTH = 1600;
const HEIGHT = 1000;

const { page, close } = await launchObsidian({ files: DEMO_VAULT });
try {
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false });
	const focusMain = () => page.evaluate(() => {
		window.activeWindow = window;
		window.activeDocument = document;
	});
	await focusMain();
	await page.waitForFunction(() => {
		const p = app.plugins.getPlugin('better-search');
		return p?.indexer.ready && p.client.indexed >= p.indexer.total;
	}, undefined, { timeout: 60000 });

	const openNote = path => page.evaluate(async p => {
		const leaf = app.workspace.getLeavesOfType('markdown')[0] ?? app.workspace.getLeaf(true);
		await leaf.openFile(app.vault.getAbstractFileByPath(p));
		app.workspace.setActiveLeaf(leaf, { focus: true });
	}, path);
	// A file explorer with folders open looks like a real vault.
	await page.evaluate(() => {
		app.workspace.leftSplit.expand();
		const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
		if (explorer) app.workspace.revealLeaf(explorer);
	});
	await openNote('Projects/Website redesign/Website redesign - plan.md');
	await page.waitForTimeout(500);

	// 1. Pop-up: a typo query, a result line selected, preview on the right.
	await focusMain();
	await page.evaluate(() => app.commands.executeCommandById('better-search:open'));
	const input = page.locator('.bsearch-modal .bsearch-input');
	await input.waitFor({ state: 'visible' });
	await input.pressSequentially('deep wrk', { delay: 40 });
	await page.waitForTimeout(400);
	await input.press('ArrowDown');
	await page.mouse.move(WIDTH - 5, HEIGHT - 5);
	await page.waitForTimeout(800);
	await page.screenshot({ path: 'Screenshot1.png' });
	await input.press('Escape');

	// 2. Side panel in the left sidebar, next to the note it found.
	await openNote('Books/Atomic Habits by James Clear.md');
	await page.evaluate(() => app.commands.executeCommandById('better-search:open-panel'));
	const panel = page.locator('.bsearch-panel .bsearch-input');
	await panel.waitFor({ state: 'visible' });
	await panel.fill('habit stack');
	await page.waitForTimeout(500);
	await page.locator('.bsearch-panel .bsearch-line').first().click();
	await page.mouse.move(WIDTH - 5, HEIGHT - 5);
	await page.waitForTimeout(800);
	await page.screenshot({ path: 'Screenshot2.png' });
	console.log('Wrote Screenshot1.png and Screenshot2.png');
} finally {
	await close();
}
