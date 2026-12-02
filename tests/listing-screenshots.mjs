// Screenshots for the Obsidian Community listing, from the made-up demo vault, in an isolated, hidden Obsidian.
//   OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian node tests/listing-screenshots.mjs <out-dir>
// Writes desktop-1..3.png (1200 × 800) and mobile-1..2.png (900 × 1600, Obsidian's own mobile layout).
// Each is captured at 2× and scaled down to the listing's exact size.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchObsidian } from './obsidian-harness.mjs';
import { DEMO_VAULT } from './demo-vault.mjs';

const OUT = process.argv[2];
if (!OUT) throw new Error('Usage: node tests/listing-screenshots.mjs <out-dir>');
mkdirSync(OUT, { recursive: true });

const { page, close } = await launchObsidian({ files: DEMO_VAULT });
try {
	const session = await page.context().newCDPSession(page);
	let size = { width: 1200, height: 800 };
	const setSize = async (width, height) => {
		size = { width, height };
		await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
	};
	const shot = async name => {
		await page.mouse.move(size.width - 2, size.height - 2);
		await page.waitForTimeout(700);
		const file = path.join(OUT, `${name}.png`);
		await page.screenshot({ path: file });
		execFileSync('sips', ['--resampleHeightWidth', String(size.height * (name.startsWith('mobile') ? 2 : 1)), String(size.width * (name.startsWith('mobile') ? 2 : 1)), file], { stdio: 'ignore' });
		console.log('Wrote', file);
	};
	const focusMain = () => page.evaluate(() => {
		window.activeWindow = window;
		window.activeDocument = document;
	});
	const openNote = p => page.evaluate(async notePath => {
		const leaf = app.workspace.getLeavesOfType('markdown')[0] ?? app.workspace.getLeaf(true);
		await leaf.openFile(app.vault.getAbstractFileByPath(notePath));
		app.workspace.setActiveLeaf(leaf, { focus: true });
	}, p);
	const waitIndexed = () => page.waitForFunction(() => {
		const p = app.plugins.getPlugin('better-search');
		return p?.indexer.ready && p.client.indexed >= p.indexer.total;
	}, undefined, { timeout: 60000 });
	const openModal = async query => {
		await focusMain();
		await page.evaluate(() => app.commands.executeCommandById('better-search:open'));
		const input = page.locator('.bsearch-modal:visible .bsearch-input');
		await input.waitFor({ state: 'visible' });
		await input.pressSequentially(query, { delay: 30 });
		await page.waitForTimeout(500);
		return input;
	};
	const closeModal = async () => {
		await page.keyboard.press('Escape');
		await page.waitForTimeout(300);
		await page.evaluate(() => document.querySelectorAll('.bsearch-modal').forEach(m => m.closest('.modal-container')?.querySelector('.modal-close-button')?.click()));
		await page.waitForFunction(() => ![...document.querySelectorAll('.bsearch-modal')].some(m => m.checkVisibility()), undefined, { timeout: 5000 });
	};

	await setSize(1200, 800);
	await focusMain();
	await waitIndexed();
	await page.evaluate(() => {
		app.workspace.leftSplit.expand();
		const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
		if (explorer) app.workspace.revealLeaf(explorer);
	});
	await openNote('Projects/Website redesign/Website redesign - plan.md');

	// Desktop 1: a typo query, grouped hits, a result line selected, live preview.
	let input = await openModal('deep wrk');
	await input.press('ArrowDown');
	await shot('desktop-1');
	await closeModal();

	// Desktop 2: the side panel next to Files, with the note it found open.
	await openNote('Books/Atomic Habits by James Clear.md');
	await page.evaluate(() => app.commands.executeCommandById('better-search:open-panel'));
	const panel = page.locator('.bsearch-panel .bsearch-input');
	await panel.waitFor({ state: 'visible' });
	await panel.fill('habit stack');
	await page.waitForTimeout(500);
	await page.locator('.bsearch-panel .bsearch-line').first().click();
	await shot('desktop-2');

	// Desktop 3: Files mode, a few letters of a title.
	await openNote('Projects/Website redesign/Website redesign - plan.md');
	input = await openModal('');
	await page.locator('.bsearch-modal:visible .bsearch-chip', { hasText: /^Files$/u }).click();
	await input.focus();
	await input.pressSequentially('nvr splt', { delay: 30 });
	await page.waitForTimeout(500);
	await shot('desktop-3');
	await closeModal();

	// Mobile: Obsidian's own mobile layout at a phone's width.
	await page.evaluate(() => app.emulateMobile(true));
	await page.waitForFunction(() => document.body.classList.contains('is-mobile'), undefined, { timeout: 30000 });
	await setSize(450, 800);
	await page.waitForTimeout(1500);
	await focusMain();
	await waitIndexed();
	await openNote('Books/Deep Work by Cal Newport.md');
	await page.evaluate(() => app.workspace.leftSplit.collapse());

	// Mobile 1: a typo query with grouped results.
	input = await openModal('deep wrk');
	await shot('mobile-1');
	await closeModal();

	// Mobile 2: Files mode with the mode chips in view.
	input = await openModal('');
	await page.locator('.bsearch-modal:visible .bsearch-chip', { hasText: /^Files$/u }).click();
	await input.focus();
	await input.pressSequentially('nvr splt', { delay: 30 });
	await page.waitForTimeout(500);
	await shot('mobile-2');
	await page.evaluate(() => app.emulateMobile(false));
} finally {
	await close();
}
