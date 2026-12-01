// Head-to-head with the real Omnisearch plugin, inside an isolated Obsidian.
//   BS_QUERIES=<queries.json> OMNISEARCH_DIR=<omnisearch plugin folder> \
//   OBSIDIAN_EXECUTABLE=... node tests/compare-omnisearch.mjs
// The query file is the bench format: [{ vault, q, t, kind }]. Each vault's
// notes are copied (read only) into a throwaway vault, Omnisearch runs with
// its own data.json settings, and every query goes to both plugins.
// Writes test-results/compare-omnisearch.json and prints a summary.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { launchObsidian } from './obsidian-harness.mjs';

const queries = JSON.parse(await readFile(process.env.BS_QUERIES, 'utf8'));
const omnisearchDir = process.env.OMNISEARCH_DIR;
if (!omnisearchDir) throw new Error('Set OMNISEARCH_DIR to an installed Omnisearch plugin folder.');
const vaults = [...new Set(queries.map(q => q.vault))];
const rows = [];

for (const vault of vaults) {
	const { page, close } = await launchObsidian({ files: {}, copyFrom: vault, extraPlugins: [omnisearchDir] });
	try {
		await page.waitForFunction(() => {
			const p = app.plugins.getPlugin('better-search');
			return p?.indexer.ready && p.client.indexed >= p.indexer.total && globalThis.omnisearch;
		}, undefined, { timeout: 180000 });
		// Omnisearch indexes in the background: wait until its result count stops changing.
		let last = -1;
		for (let stable = 0; stable < 4;) {
			const n = await page.evaluate(async () => (await globalThis.omnisearch.search('the')).length);
			stable = n === last && n > 0 ? stable + 1 : 0;
			last = n;
			await page.waitForTimeout(1000);
		}
		const mine = queries.filter(q => q.vault === vault);
		const result = await page.evaluate(async list => {
			const plugin = app.plugins.getPlugin('better-search');
			const out = [];
			for (const { q, t } of list) {
				let t0 = performance.now();
				const omni = (await globalThis.omnisearch.search(q)).map(r => r.path);
				const omniMs = performance.now() - t0;
				t0 = performance.now();
				const res = await plugin.client.search(q, { mode: 'smart', matchCase: false, wholeWord: false, folder: '', limit: 200, linesPerNote: 1 });
				const bsMs = performance.now() - t0;
				const bs = (res?.results ?? []).map(r => r.path);
				const rank = paths => paths.findIndex(p => p.includes(t)) + 1;
				out.push({ q, t, omni: rank(omni), bs: rank(bs), omniTop: omni.slice(0, 3), bsTop: bs.slice(0, 3), omniCount: omni.length, bsCount: res?.total ?? 0, omniMs, bsMs });
			}
			return out;
		}, mine.map(({ q, t }) => ({ q, t })));
		for (const [i, r] of result.entries()) rows.push({ vault: path.basename(vault), kind: mine[i].kind, ...r });

		// Screenshots of the compare window and the side panel for the first query.
		const session = await page.context().newCDPSession(page);
		await session.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
		await page.evaluate(() => { window.activeWindow = window; window.activeDocument = document; app.commands.executeCommandById('better-search:compare-omnisearch'); });
		const input = page.locator('.bsearch-compare-modal .bsearch-input');
		await input.waitFor({ state: 'visible' });
		await input.pressSequentially(process.env.BS_COMPARE_QUERY ?? mine[0].q, { delay: 20 });
		await page.waitForTimeout(1200);
		const slug = path.basename(vault).replace(/\W+/gu, '-');
		await page.screenshot({ path: `test-results/compare-${slug}.png` });
		await page.keyboard.press('Escape');
		await page.evaluate(() => app.commands.executeCommandById('better-search:open-panel'));
		const panel = page.locator('.bsearch-panel .bsearch-input');
		await panel.waitFor({ state: 'visible' });
		await panel.fill(mine[0].q);
		await page.waitForTimeout(800);
		await page.screenshot({ path: `test-results/panel-${slug}.png` });
		console.log(`${path.basename(vault)}: ${mine.length} queries, Omnisearch indexed ${last} notes for "the"`);
	} finally {
		await close();
	}
}

await mkdir('test-results', { recursive: true });
await writeFile('test-results/compare-omnisearch.json', JSON.stringify(rows, null, 1));
const top = (k, n) => rows.filter(r => r[k] >= 1 && r[k] <= n).length;
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
console.log(`\n${rows.length} queries        #1   top 3   top 10   found   median ms`);
for (const [name, k, ms] of [['Better Search', 'bs', 'bsMs'], ['Omnisearch   ', 'omni', 'omniMs']]) {
	console.log(`${name}     ${String(top(k, 1)).padStart(3)}   ${String(top(k, 3)).padStart(5)}   ${String(top(k, 10)).padStart(6)}   ${String(rows.filter(r => r[k] >= 1).length).padStart(5)}   ${median(rows.map(r => r[ms])).toFixed(1).padStart(9)}`);
}
console.log('\nQueries where they differ (rank, – = not found):');
for (const r of rows.filter(r => r.bs !== r.omni)) console.log(`  ${r.q.padEnd(34)} ${r.kind.padEnd(26)} Better Search ${r.bs || '–'}   Omnisearch ${r.omni || '–'}`);
