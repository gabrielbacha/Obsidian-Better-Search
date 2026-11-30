// Evaluate the engine on real vaults.
//   BS_QUERIES=<file.json> npm run bench
// The query file is a JSON array of { vault, q, t, kind }: `vault` is an
// absolute vault path, `t` a substring of the target note's path. Private
// query files stay outside this repo.
// Prints, per query, the target's rank in each mode, then the top-3 hit rate
// and the time per keystroke when the query is typed letter by letter.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { SearchEngine } from '../src/engine/engine';
import { SEARCH_MODES, type SearchMode } from '../src/engine/types';

interface Query {
	vault: string;
	q: string;
	t: string;
	kind: string;
}

const file = process.env.BS_QUERIES;
if (!file) throw new Error('Set BS_QUERIES to a query file (see bench/README.md).');
const queries = JSON.parse(readFileSync(file, 'utf8')) as Query[];

function walk(dir: string, root: string, out: string[]): void {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.')) continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(full, root, out);
		else if (entry.name.endsWith('.md')) out.push(path.relative(root, full));
	}
}

/** aliases and tags from YAML front matter, list or inline form. */
function frontMatterList(text: string, key: string): string[] {
	const fm = /^---\n([\s\S]*?)\n---/u.exec(text)?.[1];
	if (!fm) return [];
	const inline = new RegExp(`^${key}:\\s*\\[?([^\\n\\]]+)\\]?\\s*$`, 'mu').exec(fm);
	if (inline?.[1]?.trim()) return inline[1].split(',').map(s => s.trim().replace(/^["']|["']$/gu, '')).filter(Boolean);
	const block = new RegExp(`^${key}:\\s*\\n((?:\\s+-.*\\n?)+)`, 'mu').exec(fm);
	return block?.[1] ? block[1].split('\n').map(s => s.replace(/^\s+-\s*/u, '').trim().replace(/^["']|["']$/gu, '')).filter(Boolean) : [];
}

const engines = new Map<string, { engine: SearchEngine; ms: number; notes: number; mb: number }>();
function engineFor(vault: string) {
	let e = engines.get(vault);
	if (!e) {
		const files: string[] = [];
		walk(vault, vault, files);
		const engine = new SearchEngine();
		let bytes = 0;
		const t = performance.now();
		for (const f of files) {
			const text = readFileSync(path.join(vault, f), 'utf8');
			bytes += text.length;
			engine.upsert({ path: f, title: path.basename(f, '.md'), text, mtime: statSync(path.join(vault, f)).mtimeMs, aliases: frontMatterList(text, 'aliases'), tags: frontMatterList(text, 'tags') });
		}
		e = { engine, ms: Math.round(performance.now() - t), notes: files.length, mb: Math.round(bytes / 1e5) / 10 };
		engines.set(vault, e);
		console.log(`indexed ${path.basename(vault)}: ${e.notes} notes, ${e.mb} MB in ${e.ms} ms`);
	}
	return e.engine;
}

const modes = SEARCH_MODES as SearchMode[];
const top3 = Object.fromEntries(modes.map(m => [m, 0])) as Record<SearchMode, number>;
const found = { ...top3 };
const keystrokes: number[] = [];
const rows: string[][] = [];

for (const query of queries) {
	const engine = engineFor(query.vault);
	const row = [query.q, query.kind];
	for (const mode of modes) {
		const res = engine.search(query.q, { mode, limit: 200 });
		const rank = res.results.findIndex(r => r.path.includes(query.t)) + 1;
		if (rank >= 1) found[mode]++;
		if (rank >= 1 && rank <= 3) top3[mode]++;
		row.push(res.error ? 'err' : rank ? String(rank) : '–');
	}
	rows.push(row);
	// Type the query letter by letter in Smart mode, as a person would.
	for (let i = 1; i <= query.q.length; i++) keystrokes.push(engine.search(query.q.slice(0, i), { mode: 'smart' }).ms);
}

const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n));
console.log('\n' + [pad('query', 26), pad('kind', 22), ...modes.map(m => pad(m, 8))].join(' '));
for (const r of rows) console.log([pad(r[0] ?? '', 26), pad(r[1] ?? '', 22), ...r.slice(2).map(c => pad(c, 8))].join(' '));
console.log(`\nTarget in top 3 (of ${queries.length}):`);
for (const m of modes) console.log(`  ${pad(m, 8)} ${top3[m]}  (found at all: ${found[m]})`);
keystrokes.sort((a, b) => a - b);
const pct = (p: number) => keystrokes[Math.min(keystrokes.length - 1, Math.floor(p * keystrokes.length))] ?? 0;
console.log(`\nSmart mode per keystroke (${keystrokes.length} keystrokes): median ${pct(0.5)} ms, p95 ${pct(0.95)} ms, max ${pct(1)} ms`);
