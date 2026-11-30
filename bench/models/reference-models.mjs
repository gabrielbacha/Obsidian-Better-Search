// Search engine comparison on one vault. Usage: node bench.mjs <vaultRoot>
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync, spawnSync } from 'node:child_process';
import MiniSearch from 'minisearch';
const ROOT = process.argv[2]; const RG = '/opt/homebrew/bin/rg';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const Q = JSON.parse(fs.readFileSync(path.join(HERE, 'queries.json'), 'utf8'));
const files = execFileSync(RG, ['--files', '-g', '*.md', '-g', '!.obsidian'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').sort();
const docs = files.map(f => { const c = fs.readFileSync(path.join(ROOT, f), 'utf8'); return { id: f, c, cl: c.toLowerCase(), base: path.basename(f, '.md'), mtime: fs.statSync(path.join(ROOT, f)).mtimeMs }; });
const ms = t0 => +(performance.now() - t0).toFixed(1);
const strip = s => s.normalize('NFD').replace(/\p{Diacritic}/gu, '');

// 1. Obsidian core search: every term is a case-insensitive substring of path or content; sorted by file name A-Z (default).
function core(q) { const terms = q.toLowerCase().split(/\s+/); return docs.filter(d => terms.every(t => d.cl.includes(t) || d.id.toLowerCase().includes(t))).sort((a, b) => a.base.localeCompare(b.base)).map(d => d.id); }

// 2. Omnisearch 1.32 model: MiniSearch, fields and weights from this vault's settings, fuzziness "1" (0.1), prefix >= 3, AND.
const tok = s => strip(s).toLowerCase().split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
const heads = (c, n) => c.split('\n').filter(l => l.startsWith('#'.repeat(n) + ' ')).join(' ');
let t0 = performance.now();
const mini = new MiniSearch({ fields: ['basename', 'directory', 'headings1', 'headings2', 'headings3', 'content'], tokenize: tok, processTerm: t => t });
mini.addAll(docs.map(d => ({ id: d.id, basename: d.base, directory: path.dirname(d.id), headings1: heads(d.c, 1), headings2: heads(d.c, 2), headings3: heads(d.c, 3), content: d.c })));
const omniIndexMs = ms(t0);
function omni(q) { return mini.search(tok(q).join(' '), { combineWith: 'AND', prefix: t => t.length >= 3, fuzzy: t => t.length <= 3 ? 0 : t.length <= 5 ? 0.05 : 0.1, boost: { basename: 10, directory: 7, headings1: 6, headings2: 5, headings3: 4 } }).map(r => r.id); }

// 3. Another Quick Switcher Grep: one ripgrep run per space-separated term (regex, smart case), files must match all, newest first.
function aqs(q) { const sets = q.split(/\s+/).map(t => new Set(spawnSync(RG, [/[A-Z]/.test(t) ? '' : '-i', '-l', '--follow', '-t', 'md', '--', t, '.'].filter(Boolean), { cwd: ROOT, encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean).map(p => p.replace(/^\.\//, ''))));
  const mt = Object.fromEntries(docs.map(d => [d.id, d.mtime])); return [...sets[0]].filter(f => sets.every(s => s.has(f))).sort((a, b) => mt[b] - mt[a]); }

// 4. VS Code search in files (Cmd+Shift+F): ripgrep, whole input as one literal string, case-insensitive, results by path.
function vscFind(q) { return spawnSync(RG, ['-F', '-i', '-l', '-t', 'md', '--', q, '.'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean).map(p => p.replace(/^\.\//, '')).sort(); }

// 5. VS Code quick open (Cmd+P): port of scoreFuzzy from src/vs/base/common/fuzzyScorer.ts; label match beats path match; every space piece must match.
function charScore(qc, qcl, t, tl, j, seq) { if (qcl !== tl[j]) return 0; let s = 1; if (seq > 0) s += Math.min(seq, 3) * 6 + Math.max(0, seq - 3) * 3; if (qc === t[j]) s += 1; if (j === 0) s += 8; else { const p = t[j - 1]; if (p === '/' || p === '\\') s += 5; else if ('_-. \'":'.includes(p)) s += 4; else if (t[j] !== tl[j] && p === p.toLowerCase()) s += 2; } return s; }
function scoreFuzzy(t, q) { const tl = t.toLowerCase(), ql = q.toLowerCase(), n = ql.length, m = tl.length; if (!n || n > m) return 0; const S = new Int32Array(n * m), M = new Int32Array(n * m);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = i * m + j, left = j > 0 ? S[x - 1] : 0, diag = i > 0 && j > 0 ? S[x - m - 1] : 0, seq = i > 0 && j > 0 ? M[x - m - 1] : 0;
    const sc = (!diag && i > 0) ? 0 : charScore(q[i], ql[i], t, tl, j, seq); if (sc && diag + sc >= left) { M[x] = seq + 1; S[x] = diag + sc; } else { M[x] = 0; S[x] = left; } } return S[n * m - 1]; }
function vscOpen(q) { const pieces = q.split(/\s+/); const out = []; for (const d of docs) { let total = 0, ok = true; for (const p of pieces) { const l = scoreFuzzy(d.base, p); const s = l ? (1 << 17) + l : scoreFuzzy(d.id, p); if (!s) { ok = false; break; } total += s; } if (ok) out.push([total, d.id]); } return out.sort((a, b) => b[0] - a[0] || a[1].length - b[1].length).map(x => x[1]); }

// 6. Lemons Search model (Rust, nucleo-matcher): see lemons/src/main.rs.
fs.writeFileSync(path.join(HERE, 'q.txt'), Q.map(x => x.q).join('\n'));
const lem = spawnSync(path.join(HERE, 'lemons/target/release/lemons'), [ROOT, path.join(HERE, 'q.txt')], { input: files.join('\n'), encoding: 'utf8', maxBuffer: 1 << 28 }).stdout.trim().split('\n').map(l => JSON.parse(l));

const engines = { core, omni, aqs, vscFind, vscOpen };
const rows = Q.map((x, i) => { const r = { q: x.q, kind: x.kind, target: x.t };
  for (const [k, f] of Object.entries(engines)) { f(x.q); const t = performance.now(); const res = f(x.q); r[k] = { ms: ms(t), n: res.length, rank: res.findIndex(id => id.includes(x.t)) + 1, top: res[0] || '' }; }
  const L = lem[i]; L.paths = L.paths.map(k => files[k]); L.text = L.text.map(k => files[k]); r.lemonsFiles = { ms: L.ms, n: L.pathsN, rank: L.paths.findIndex(id => id.includes(x.t)) + 1, top: L.paths[0] || '' };
  r.lemonsText = { ms: L.ms, n: L.textN, rank: L.text.findIndex(id => id.includes(x.t)) + 1, top: L.text[0] || '' }; return r; });
fs.writeFileSync(path.join(HERE, 'results.json'), JSON.stringify({ files: files.length, bytes: docs.reduce((a, d) => a + d.c.length, 0), omniIndexMs, rows }, null, 1));
const cols = ['core', 'omni', 'aqs', 'vscFind', 'vscOpen', 'lemonsFiles', 'lemonsText'];
console.log(`${files.length} notes, omnisearch index ${omniIndexMs} ms\n` + ['query', 'kind', ...cols].join(' | '));
for (const r of rows) console.log([r.q, r.kind, ...cols.map(c => `${r[c].rank || '–'}/${r[c].n} ${r[c].ms}ms`)].join(' | '));

// 7. Prototype: reciprocal rank fusion of title fuzzy (VS Code scorer), Omnisearch-style BM25, Lemons-style fuzzy-term blocks.
// Omni fuzziness raised to 0.2 for words of 6+ letters so swapped letters ("conecpt") still match.
function omni2(q) { return mini.search(tok(q).join(' '), { combineWith: 'AND', prefix: t => t.length >= 3, fuzzy: t => t.length <= 3 ? 0 : t.length <= 5 ? 0.1 : 0.2, boost: { basename: 10, directory: 7, headings1: 6, headings2: 5, headings3: 4 } }).map(r => r.id); }
const fused = Q.map((x, i) => { const lists = [vscOpen(x.q), omni2(x.q), lem[i].text]; const s = {};
  lists.forEach((l, w) => l.slice(0, 50).forEach((id, r) => { s[id] = (s[id] || 0) + 1 / (10 + r) * (w === 0 ? 1.5 : 1); }));
  const res = Object.keys(s).sort((a, b) => s[b] - s[a]); return { q: x.q, rank: res.findIndex(id => id.includes(x.t)) + 1, n: res.length }; });
const all = [...cols, 'fused']; rows.forEach((r, i) => r.fused = fused[i]);
console.log('\nTarget in top 3 (of ' + rows.length + ' queries):'); for (const c of all) console.log(c.padEnd(12), rows.filter(r => r[c].rank >= 1 && r[c].rank <= 3).length, '| found at all:', rows.filter(r => r[c].rank >= 1).length);
console.log('fused ranks:', fused.map(f => `${f.q}=${f.rank || '–'}`).join(', '));
fs.writeFileSync(path.join(HERE, 'results.json'), JSON.stringify({ files: files.length, omniIndexMs, rows }, null, 1));
