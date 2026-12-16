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
// Other file types (issues #3 and #4): a canvas and a base are searched by
// their text, a PDF and an image by name, and listed with ext:.
FILES['Boards/Launch plan.canvas'] = JSON.stringify({ nodes: [{ id: 'a', type: 'text', text: 'Pricing experiment for the launch', x: 0, y: 0, width: 300, height: 120 }, { id: 'b', type: 'group', label: 'Week one', x: -20, y: -40, width: 360, height: 200 }], edges: [] });
FILES['Bases/Reading list.base'] = 'views:\n  - type: table\n    name: Unread books\n';
FILES['Files/Invoice 2026.pdf'] = minimalPdf();
FILES['Images/Cover.png'] = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** A valid one-page PDF, so Obsidian's PDF embed can draw it. */
function minimalPdf() {
	const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] >>'];
	let out = '%PDF-1.4\n';
	const offsets = objects.map((body, i) => { const at = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
	const xref = out.length;
	out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return out;
}

// Enough matching notes to overfill the result list, for the footer check.
for (let i = 1; i <= 40; i++) FILES[`Zebras/Zebra ${i}.md`] = `# Zebra ${i}\n\nzebra stripes one\n\nzebra stripes two\n\nzebra stripes three\n`;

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
		await page.locator(`.bsearch-modal .bsearch-chip:nth-child(${['smart', 'exact', 'files', 'content', 'prefix', 'regex'].indexOf(s.mode) + 1})`).click();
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

	// Mouse: a click selects and previews without opening, a double-click opens.
	{
		const input = page.locator('.bsearch-modal .bsearch-input');
		const first = scenarios[0];
		await page.locator('.bsearch-modal .bsearch-chip:nth-child(1)').click();
		await input.fill('');
		// Rest the mouse over the bottom of the list while typing.
		const box = await page.locator('.bsearch-modal .bsearch-results').boundingBox();
		await page.mouse.move(box.x + box.width / 2, box.y + box.height - 20);
		await input.pressSequentially(first.query, { delay: 25 });
		await page.waitForTimeout(300);
		const selectedIndex = await page.evaluate(() => [...document.querySelectorAll('.bsearch-modal .bsearch-item')].findIndex(e => e.classList.contains('is-selected')));
		check(selectedIndex === 0, `typing with the mouse over the list keeps the best match selected (selected row ${selectedIndex})`);
		const lines = page.locator('.bsearch-modal .bsearch-line');
		if (await lines.count()) {
			await lines.first().click();
			await page.waitForTimeout(300);
			const after = await page.evaluate(() => ({
				open: Boolean(document.querySelector('.bsearch-modal')),
				selected: document.querySelector('.bsearch-modal .bsearch-line')?.classList.contains('is-selected'),
				focus: document.activeElement?.classList.contains('bsearch-input'),
			}));
			check(after.open && after.selected && after.focus, `click selects a line and keeps the pop-up open (open ${after.open}, selected ${after.selected}, input focused ${after.focus})`);
			await lines.first().dblclick();
			await page.locator('.bsearch-modal').waitFor({ state: 'detached' });
			const opened = await page.evaluate(() => app.workspace.activeEditor?.file?.basename);
			check(opened === first.top, `double-click opened "${opened}"`);
			await openModal();
		}
	}

	// Ctrl/Cmd+click and middle-click open a result in a background tab and keep the search open.
	for (const [how, click] of [
		['Ctrl/Cmd+click', l => l.click({ modifiers: ['ControlOrMeta'] })],
		['middle-click', l => l.click({ button: 'middle' })],
		['Ctrl/Cmd+Enter', async l => { await l.click(); await page.keyboard.press('ControlOrMeta+Enter'); }],
	]) {
		const input = page.locator('.bsearch-modal .bsearch-input');
		const first = scenarios[0];
		await page.locator('.bsearch-modal .bsearch-chip:nth-child(1)').click();
		await input.fill(first.query);
		await page.waitForFunction(() => / ms$/u.test(document.querySelector('.bsearch-modal .bsearch-stats')?.textContent ?? ''));
		await page.waitForTimeout(250);
		const before = await page.evaluate(() => ({ leaves: app.workspace.getLeavesOfType('markdown').length, active: app.workspace.getMostRecentLeaf()?.id }));
		await click(page.locator('.bsearch-modal .bsearch-line').first());
		await page.waitForTimeout(500);
		const after = await page.evaluate(() => ({
			open: Boolean(document.querySelector('.modal.bsearch-modal')),
			focus: document.activeElement?.classList.contains('bsearch-input'),
			leaves: app.workspace.getLeavesOfType('markdown').length,
			active: app.workspace.getMostRecentLeaf()?.id,
			newest: app.workspace.getLeavesOfType('markdown').at(-1)?.view?.file?.basename,
		}));
		check(after.open && after.focus, `${how} keeps the search open and focused (open ${after.open}, input focused ${after.focus})`);
		check(after.leaves === before.leaves + 1 && after.newest === first.top, `${how} opened "${after.newest}" in a new tab (${before.leaves} → ${after.leaves} tabs)`);
		check(after.active === before.active, `${how} leaves the current tab active`);
	}

	// Within a minute of closing, the pop-up comes back to the same search;
	// after a minute, or once the box was cleared, it starts empty.
	{
		const input = page.locator('.bsearch-modal .bsearch-input');
		const first = scenarios[0];
		await page.locator('.bsearch-modal .bsearch-chip:nth-child(2)').click();
		await input.fill(first.query);
		await page.waitForFunction(() => / ms$/u.test(document.querySelector('.bsearch-modal .bsearch-stats')?.textContent ?? ''));
		await page.waitForTimeout(250);
		await input.press('ArrowDown');
		const read = () => page.evaluate(() => ({
			query: document.querySelector('.bsearch-modal .bsearch-input')?.value,
			mode: document.querySelector('.bsearch-modal .bsearch-chip.is-active .bsearch-chip-label')?.textContent,
			selected: [...document.querySelectorAll('.bsearch-modal .bsearch-item')].findIndex(e => e.classList.contains('is-selected')),
		}));
		const before = await read();
		await page.keyboard.press('Escape');
		await page.locator('.modal.bsearch-modal').waitFor({ state: 'detached' });
		await openModal();
		await page.waitForTimeout(400);
		const after = await read();
		check(after.query === before.query && after.mode === before.mode && after.selected === before.selected, `reopening within a minute restores "${after.query}" in ${after.mode} mode, row ${after.selected} (was "${before.query}", ${before.mode}, row ${before.selected})`);
		await page.keyboard.press('Escape');
		await page.locator('.modal.bsearch-modal').waitFor({ state: 'detached' });
		await page.evaluate(() => { app.plugins.getPlugin('better-search').lastSearch.closedAt -= 61000; });
		await openModal();
		const expired = await read();
		check(expired.query === '', `after a minute the pop-up opens empty ("${expired.query}")`);
		await input.fill(first.query);
		await input.fill('');
		await page.keyboard.press('Escape');
		await page.locator('.modal.bsearch-modal').waitFor({ state: 'detached' });
		await openModal();
		const cleared = await read();
		check(cleared.query === '', `a cleared search is not restored ("${cleared.query}")`);
		await page.locator('.bsearch-modal .bsearch-chip:nth-child(1)').click();
	}

	// Each mode chip shows its shortcut, and a full result list leaves the footer inside the frame.
	{
		const keys = await page.locator('.modal.bsearch-modal .bsearch-chip-key').allTextContents();
		check(keys.length === 6 && keys.every((k, i) => k.endsWith(String(i + 1))), `mode chips show their shortcuts: ${keys.join(', ')}`);
		const input = page.locator('.bsearch-modal .bsearch-input');
		await input.fill(real ? scenarios[0].query : 'zebra stripes');
		await page.waitForFunction(() => / ms$/u.test(document.querySelector('.bsearch-modal .bsearch-stats')?.textContent ?? ''));
		await page.waitForTimeout(300);
		const fit = await page.evaluate(() => {
			const frame = document.querySelector('.modal.bsearch-modal').getBoundingClientRect();
			const footer = document.querySelector('.bsearch-footer').getBoundingClientRect();
			const list = document.querySelector('.bsearch-modal .bsearch-results');
			return { overflow: Math.round(footer.bottom - frame.bottom), full: list.scrollHeight > list.clientHeight };
		});
		check(fit.overflow <= 0 && (real || fit.full), `footer stays inside the pop-up with a full result list (${fit.overflow}px past the frame, list overflows: ${fit.full})`);
		await shot('19-full-list');
	}

	// Other file types: canvas and base text, ext: listings, embeds in the preview.
	if (!real) {
		const input = page.locator('.bsearch-modal .bsearch-input');
		const run = async query => {
			await input.fill(query);
			await page.waitForFunction(q => document.querySelector('.bsearch-modal .bsearch-input')?.value === q && / ms$/u.test(document.querySelector('.bsearch-modal .bsearch-stats')?.textContent ?? ''), query);
			await page.waitForTimeout(500);
			return page.evaluate(() => ({
				titles: [...document.querySelectorAll('.bsearch-modal .bsearch-note .bsearch-title')].map(e => e.textContent),
				embed: Boolean(document.querySelector('.bsearch-modal .bsearch-preview-embed .internal-embed, .bsearch-modal .bsearch-preview-embed img')),
			}));
		};
		const canvas = await run('pricing experiment');
		await page.waitForTimeout(1500);
		check(canvas.titles[0] === 'Launch plan.canvas', `a canvas text card is found: ${canvas.titles.join(', ')}`);
		check(canvas.embed, 'the preview embeds the canvas');
		await shot('20-canvas');
		const base = await run('unread books');
		check(base.titles[0] === 'Reading list.base', `a base view name is found: ${base.titles.join(', ')}`);
		await shot('21-base');
		const hidden = await run('invoice');
		check(!hidden.titles.includes('Invoice 2026.pdf'), `a plain search leaves attachments out: ${hidden.titles.join(', ')}`);
		const pdf = await run('ext:pdf');
		check(pdf.titles.length === 1 && pdf.titles[0] === 'Invoice 2026.pdf', `ext:pdf lists every PDF: ${pdf.titles.join(', ')}`);
		check(pdf.embed, 'the preview embeds the PDF');
		await shot('22-ext-pdf');
		const images = await run('ext:png,jpg');
		check(images.titles.length === 1 && images.titles[0] === 'Cover.png', `ext:png,jpg lists every image: ${images.titles.join(', ')}`);
		await shot('23-ext-images');
		await input.fill('');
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

	// Left sidebar tab, added once on first load.
	const inLeft = await page.evaluate(() => app.workspace.getLeavesOfType('better-search-view').some(l => l.getRoot() === app.workspace.leftSplit));
	check(inLeft, 'Better Search has a tab in the left sidebar');

	// Cmd/Ctrl+Shift+F: Obsidian's search while the setting is off, Better Search when on.
	await page.keyboard.press('Escape');
	const pressSearchKey = async () => {
		await focusMain();
		await page.evaluate(() => app.workspace.getLeavesOfType('markdown')[0] && app.workspace.setActiveLeaf(app.workspace.getLeavesOfType('markdown')[0], { focus: true }));
		await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+F' : 'Control+Shift+F');
		await page.waitForTimeout(500);
		return page.evaluate(() => ({
			modal: Boolean(document.querySelector('.bsearch-modal')),
			core: app.workspace.getLeavesOfType('search').some(l => l.view.containerEl.isShown()),
		}));
	};
	const off = await pressSearchKey();
	check(!off.modal && off.core, `setting off: the key opens Obsidian's search (core ${off.core}, Better Search ${off.modal})`);
	await page.evaluate(async () => {
		const p = app.plugins.getPlugin('better-search');
		p.settings.searchKey = 'modal';
		await p.saveSettings();
		app.workspace.leftSplit.collapse();
	});
	const on = await pressSearchKey();
	check(on.modal, `setting on: the key opens the Better Search pop-up (Better Search ${on.modal})`);
	await shot('21-search-key');
	await page.keyboard.press('Escape');

	check(errors.length === 0, `no renderer errors (${errors.length})`);
} finally {
	await close();
}
if (failures.length) {
	console.error(`\n${failures.length} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll checks passed.');
