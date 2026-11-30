// Integration test against an installed Obsidian, in an isolated profile and vault.
// Never opens, modifies, or closes the user's existing vault or window.
//   OBSIDIAN_EXECUTABLE=/Applications/Obsidian.app/Contents/MacOS/Obsidian npm run test:obsidian
// Optional: BS_FIXTURE_VAULT=<vault> copies a real vault's notes (read only)
// into the disposable vault, with BS_SCENARIOS=<file.json> holding matching
// scenarios. Screenshots go to test-results/ (gitignored).
import { mkdir, readFile } from 'node:fs/promises';
import { launchObsidian } from './obsidian-harness.mjs';

const FILES = {
	'Research/Obsidian search alternatives research.md': '# Options\n\nOmnisearch uses MiniSearch.\n\nVS Code uses ripgrep for find in files.\n',
	'Books/Never split the difference.md': '---\naliases: [NSTD]\n---\n# Negotiation\n\nUse **tactical empathy** to label emotions.\n\n## Audit\n\nAn accusation audit lists the worst things they could say.\n',
	'Books/Good to Great.md': '## The Hedgehog Concept\n\nThe hedgehog concept sits where three circles meet.\n\n' + 'Filler paragraph about companies.\n\n'.repeat(40) + '## Flywheel\n\nThe flywheel builds momentum, turn by turn.\n',
	'Books/Sapiens.md': 'The cognitive revolution started 70,000 years ago.\n\nSee [[Good to Great]].\n',
	'Daily/2026-11-30.md': '- Read about empathy\n- Café meeting with Zoë\n',
};

// Each scenario: query typed in a mode, the note expected first, and for
// `open` the note and line expected after Enter on the first result line.
const DEFAULT_SCENARIOS = [
	{ mode: 'smart', query: 'tactical empathy', top: 'Never split the difference', open: { line: 5 } },
	{ mode: 'files', query: 'nvr splt', top: 'Never split the difference' },
	{ mode: 'content', query: 'hedgehog conecpt', top: 'Good to Great' },
	{ mode: 'prefix', query: 'obs se al', top: 'Obsidian search alternatives research' },
	{ mode: 'exact', query: 'accusation audit', top: 'Never split the difference' },
	{ mode: 'regex', query: 'fly\\w+ builds', top: 'Good to Great', open: { line: 86 } },
];

const scenarios = process.env.BS_SCENARIOS ? JSON.parse(await readFile(process.env.BS_SCENARIOS, 'utf8')) : DEFAULT_SCENARIOS;
const real = Boolean(process.env.BS_FIXTURE_VAULT);
const { page, errors, close } = await launchObsidian({ files: real ? {} : FILES, copyFrom: process.env.BS_FIXTURE_VAULT });
const failures = [];
const check = (ok, message) => {
	console.log(`${ok ? 'PASS' : 'FAIL'}: ${message}`);
	if (!ok) failures.push(message);
};
await mkdir('test-results', { recursive: true });
const shot = name => page.screenshot({ path: `test-results/${name}.png` });

try {
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });

	// The hidden test window never gets OS focus, so Obsidian's activeWindow
	// can point at another document and modals would open there.
	const focusMain = () => page.evaluate(() => {
		window.dispatchEvent(new Event('focus'));
		window.activeWindow = window;
		window.activeDocument = document;
	});
	await focusMain();

	const t0 = Date.now();
	await page.waitForFunction(() => {
		const p = app.plugins.getPlugin('better-search');
		return p?.indexer.ready && p.client.indexed >= p.indexer.total;
	}, undefined, { timeout: 120000 });
	const indexed = await page.evaluate(() => app.plugins.getPlugin('better-search').client.indexed);
	console.log(`Indexed ${indexed} notes in about ${Date.now() - t0} ms after layout ready.`);

	// Open a note first so "Recent notes" has something to show.
	await page.evaluate(async () => {
		const first = app.vault.getMarkdownFiles()[0];
		await app.workspace.getLeaf().openFile(first);
	});

	const openModal = async () => {
		await focusMain();
		await page.evaluate(() => app.commands.executeCommandById('better-search:open'));
		await page.locator('.bsearch-modal .bsearch-input').waitFor({ state: 'visible' });
	};
	await openModal();
	await shot('00-empty');

	for (const [i, s] of scenarios.entries()) {
		const input = page.locator('.bsearch-modal .bsearch-input');
		await page.locator(`.bsearch-modal .bsearch-chip:nth-child(${['smart', 'files', 'content', 'prefix', 'exact', 'regex'].indexOf(s.mode) + 1})`).click();
		await input.fill('');
		await input.pressSequentially(s.query, { delay: 25 });
		await page.waitForFunction(q => {
			const stats = document.querySelector('.bsearch-modal .bsearch-stats')?.textContent ?? '';
			return document.querySelector('.bsearch-modal .bsearch-input')?.value === q && / ms$/u.test(stats);
		}, s.query);
		await page.waitForTimeout(250);
		const state = await page.evaluate(() => ({
			top: document.querySelector('.bsearch-modal .bsearch-note .bsearch-title')?.textContent,
			active: document.querySelector('.bsearch-modal .bsearch-chip.is-active')?.textContent,
			stats: document.querySelector('.bsearch-modal .bsearch-stats')?.textContent,
			highlighted: document.querySelectorAll('.bsearch-modal .bsearch-hl').length,
			preview: document.querySelector('.bsearch-modal .bsearch-preview-title')?.textContent,
		}));
		check(state.top === s.top, `${s.mode} "${s.query}" → first result "${state.top}" (expected "${s.top}"), ${state.stats}`);
		check(state.highlighted > 0, `${s.mode} "${s.query}" highlights ${state.highlighted} matches`);
		check(state.preview === state.top, `${s.mode} preview shows "${state.preview}"`);
		await shot(`${String(i + 1).padStart(2, '0')}-${s.mode}`);

		if (s.open) {
			// Move to the first result line, check the preview follows, then open it.
			await input.press('ArrowDown');
			await page.waitForTimeout(250);
			const target = await page.evaluate(() => document.querySelector('.bsearch-modal .bsearch-target-block')?.textContent?.slice(0, 80));
			check(Boolean(target), `${s.mode} preview marks the match line: "${target}"`);
			await shot(`${String(i + 1).padStart(2, '0')}-${s.mode}-line`);
			await input.press('Enter');
			await page.locator('.bsearch-modal').waitFor({ state: 'detached' });
			await page.waitForTimeout(400);
			const opened = await page.evaluate(() => {
				const view = app.workspace.activeEditor;
				return { file: view?.file?.basename, line: view?.editor?.getCursor('from').line, selection: view?.editor?.getSelection() };
			});
			const lineOk = s.open.line === undefined || opened.line === s.open.line;
			check(opened.file === s.top && lineOk, `Enter opened "${opened.file}" at line ${opened.line} with "${opened.selection}" selected (expected line ${s.open.line})`);
			await shot(`${String(i + 1).padStart(2, '0')}-${s.mode}-opened`);
			await openModal();
		}
	}

	// Keystroke timings inside Obsidian, Smart mode, read from the stats line.
	const timings = [];
	const input = page.locator('.bsearch-modal .bsearch-input');
	await page.locator('.bsearch-modal .bsearch-chip:nth-child(1)').click();
	for (const s of scenarios) {
		await input.fill('');
		for (const ch of s.query) {
			await input.press(ch === ' ' ? 'Space' : ch);
			await page.waitForFunction(q => document.querySelector('.bsearch-modal .bsearch-input')?.value === q && / ms$/u.test(document.querySelector('.bsearch-modal .bsearch-stats')?.textContent ?? ''), await input.inputValue());
			const ms = Number(/([\d.]+) ms$/u.exec((await page.locator('.bsearch-modal .bsearch-stats').textContent()) ?? '')?.[1]);
			if (Number.isFinite(ms)) timings.push(ms);
		}
	}
	timings.sort((a, b) => a - b);
	console.log(`In-app Smart search per keystroke (${timings.length}): median ${timings[Math.floor(timings.length / 2)]} ms, max ${timings[timings.length - 1]} ms`);
	await page.keyboard.press('Escape');

	// Side panel.
	await focusMain();
	await page.evaluate(() => app.commands.executeCommandById('better-search:open-panel'));
	const panelInput = page.locator('.bsearch-panel .bsearch-input');
	await panelInput.waitFor({ state: 'visible' });
	const first = scenarios[0];
	await panelInput.fill(first.query);
	await page.waitForFunction(() => / ms$/u.test(document.querySelector('.bsearch-panel .bsearch-stats')?.textContent ?? ''));
	await page.waitForTimeout(300);
	const panelTop = await page.locator('.bsearch-panel .bsearch-note .bsearch-title').first().textContent();
	check(panelTop === first.top, `panel "${first.query}" → "${panelTop}"`);
	await shot('20-panel');

	check(errors.length === 0, `no renderer errors (${errors.length})`);
} finally {
	await close();
}
if (failures.length) {
	console.error(`\n${failures.length} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll checks passed.');
