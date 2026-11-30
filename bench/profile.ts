// Time each mode on growing prefixes of a few queries: BS_VAULT=<vault> npm run bench:profile
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SearchEngine } from '../src/engine/engine';
import { SEARCH_MODES } from '../src/engine/types';
const vault = process.env.BS_VAULT ?? '';
const engine = new SearchEngine();
const walk = (d: string): void => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.md')) engine.upsert({ path: path.relative(vault, f), title: path.basename(f, '.md'), text: readFileSync(f, 'utf8'), mtime: 0 }); } };
walk(vault);
for (const q of (process.env.BS_PROFILE ?? 't,ta,tac,tact,tactical,tactical e,tactical empathy,obs se al,hedgehog conecpt').split(',')) {
	const row = SEARCH_MODES.map(m => { engine.search(q, { mode: m }); const r = engine.search(q, { mode: m }); return `${m} ${r.ms}`; });
	console.log(q.padEnd(20), row.join(' | '));
}
