// The matchers behind each search mode. Each returns hits sorted best first;
// result lines are built lazily, only for the hits that get shown.
import { scoreItem } from './fuzzy-scorer';
import { makeLine } from './lines';
import type { IndexedNote, SearchIndex } from './search-index';
import { expand, prefixRange, type Expansion } from './terms';
import { escapeRegExp, fold, tokens, wordRanges } from './text';
import type { LineMatch, Range } from './types';

export interface Hit {
	note: IndexedNote;
	score: number;
	titleRanges: Range[];
	alias?: { text: string; ranges: Range[] };
	/** Matching lines or blocks, known without building the lines. */
	lineCount: number;
	lines: (max: number) => { lines: LineMatch[]; count: number };
}

export type Accept = (note: IndexedNote) => boolean;

const NO_LINES = () => ({ lines: [], count: 0 });

function liveNotes(index: SearchIndex, accept: Accept): IndexedNote[] {
	return index.notes.filter((n): n is IndexedNote => !!n && accept(n));
}

// ── Files: VS Code quick-open scoring on title, aliases and folder ───────────

export function matchFiles(index: SearchIndex, query: string, accept: Accept): Hit[] {
	const hits: Hit[] = [];
	for (const note of liveNotes(index, accept)) {
		const main = scoreItem(note.title, note.folder, query);
		let best: Hit | undefined = main.score ? { note, score: main.score, titleRanges: main.labelRanges, lineCount: 0, lines: NO_LINES } : undefined;
		for (const alias of note.aliases) {
			const a = scoreItem(alias, note.folder, query);
			if (a.score && a.score > (best?.score ?? 0) && !a.viaPath) {
				best = { note, score: a.score * 0.98, titleRanges: [], alias: { text: alias, ranges: a.labelRanges }, lineCount: 0, lines: NO_LINES };
			}
		}
		if (best) hits.push(best);
	}
	return hits.sort((a, b) => b.score - a.score || a.note.path.length - b.note.path.length);
}

// ── Word prefixes: "obs se al" → "Obsidian search alternatives research" ─────

/** Positions of title or line words matched in order, each query word a word start. */
function prefixMatch(words: { text: string; start: number }[], query: string[]): { ranges: Range[]; gaps: number; first: number } | undefined {
	const ranges: Range[] = [];
	let w = 0;
	let gaps = 0;
	let first = -1;
	let last = -1;
	for (const q of query) {
		while (w < words.length && !(words[w]?.text ?? '').startsWith(q)) w++;
		const word = words[w];
		if (!word) return undefined;
		if (first < 0) first = w;
		if (last >= 0) gaps += w - last - 1;
		ranges.push([word.start, word.start + q.length]);
		last = w;
		w++;
	}
	return { ranges, gaps, first };
}

function prefixScore(m: { gaps: number; first: number }, n: number): number {
	return n * 10 - m.gaps * 2 - m.first;
}

export function matchPrefix(index: SearchIndex, query: string, accept: Accept): Hit[] {
	const q = tokens(fold(query)).map(t => t.text);
	if (!q.length) return [];
	const byNote = new Map<number, Hit>();

	// Titles and aliases.
	for (const note of liveNotes(index, accept)) {
		for (const [label, isAlias] of [[note.title, false], ...note.aliases.map(a => [a, true] as const)] as const) {
			const m = prefixMatch(tokens(fold(label)), q);
			if (!m) continue;
			const score = 1000 + prefixScore(m, q.length);
			if (score > (byNote.get(note.id)?.score ?? 0)) {
				byNote.set(note.id, { note, score, titleRanges: isAlias ? [] : m.ranges, alias: isAlias ? { text: label, ranges: m.ranges } : undefined, lineCount: 0, lines: NO_LINES });
			}
		}
	}

	// Lines: candidate blocks hold a word starting with every query word.
	// One or two letters would match nearly every line, so titles only then.
	if (q.join('').length < 3) return [...byNote.values()].sort((a, b) => b.score - a.score || b.note.mtime - a.note.mtime);
	let candidates: Set<number> | undefined;
	for (const word of [...new Set(q)].sort((a, b) => b.length - a.length)) {
		const blocks = new Set<number>();
		for (const t of prefixRange(index, word)) {
			const list = index.postings[t] ?? [];
			for (let i = 0; i < list.length; i += 2) {
				const b = list[i] ?? 0;
				if (!candidates || candidates.has(b)) blocks.add(b);
			}
		}
		candidates = blocks;
		if (!candidates.size) break;
	}
	const lineTest = new RegExp(q.map(w => `(?<![\\p{L}\\p{N}])${escapeRegExp(w)}`).join('.*?'), 'u');
	const lineHits = new Map<number, { score: number; lines: number[] }>();
	for (const b of candidates ?? []) {
		const block = index.blocks[b];
		const note = block?.alive ? index.notes[block.note] : undefined;
		if (!block || !note || !accept(note)) continue;
		const folded = index.textFold(note);
		for (let line = block.start; line <= block.end; line++) {
			const start = note.lineStarts[line] ?? 0;
			const end = (note.lineStarts[line + 1] ?? folded.length + 1) - 1;
			const lineText = folded.slice(start, end);
			if (!lineTest.test(lineText)) continue;
			const m = prefixMatch(tokens(lineText), q);
			if (!m) continue;
			const entry = lineHits.get(note.id) ?? { score: 0, lines: [] };
			entry.score = Math.max(entry.score, prefixScore(m, q.length));
			entry.lines.push(line);
			lineHits.set(note.id, entry);
		}
	}
	const highlight = (shown: string) => prefixMatch(tokens(fold(shown)), q)?.ranges ?? [];
	for (const [id, entry] of lineHits) {
		const note = index.notes[id];
		if (!note) continue;
		const lines = (max: number) => ({ lines: entry.lines.slice(0, max * 2).map(l => makeLine(note, l, highlight)).filter((x): x is LineMatch => !!x).slice(0, max), count: entry.lines.length });
		const existing = byNote.get(id);
		const score = entry.score + Math.log2(1 + entry.lines.length);
		if (existing) {
			existing.score += score;
			existing.lines = lines;
			existing.lineCount = entry.lines.length;
		} else byNote.set(id, { note, score, titleRanges: [], lineCount: entry.lines.length, lines });
	}
	return [...byNote.values()].sort((a, b) => b.score - a.score || b.note.mtime - a.note.mtime);
}

// ── Content: BM25 over blocks with fuzzy word expansion and nearness ─────────

const K1 = 1.2;
const B = 0.75;

export function matchContent(index: SearchIndex, query: string, accept: Accept, wholeWord: boolean): Hit[] {
	const words = [...new Set(tokens(fold(query)).map(t => t.text))];
	if (!words.length) return [];
	const n = words.length;
	const expansions: Expansion[][] = words.map(w => expand(index, w, wholeWord));
	const avgLen = index.totalBlockLength / Math.max(1, index.liveBlocks);
	const N = index.liveBlocks;

	// Best score of each query word in each block, in one dense array
	// (block × word) plus the list of blocks touched.
	const blockCount = index.blocks.length;
	const scores = new Float64Array(blockCount * n);
	const touched: number[] = [];
	const seen = new Uint8Array(blockCount);
	const matchedTerms = words.map(() => new Set<string>());
	expansions.forEach((list, i) => {
		for (const { term, weight } of list) {
			const df = index.df[term] ?? 0;
			const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
			const post = index.postings[term] ?? [];
			for (let p = 0; p < post.length; p += 2) {
				const b = post[p] ?? 0;
				const block = index.blocks[b];
				if (!block?.alive) continue;
				const tf = post[p + 1] ?? 1;
				const s = weight * idf * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * block.seq.length) / avgLen)));
				if (!seen[b]) {
					seen[b] = 1;
					touched.push(b);
				}
				const x = b * n + i;
				if (s > (scores[x] ?? 0)) scores[x] = s;
			}
			matchedTerms[i]?.add(index.termText[term] ?? '');
		}
	});
	const blockSum = (b: number) => {
		let total = 0;
		for (let i = 0; i < n; i++) total += scores[b * n + i] ?? 0;
		return total;
	};

	const termToWord = new Map<number, number>();
	expansions.forEach((list, i) => list.forEach(e => termToWord.has(e.term) || termToWord.set(e.term, i)));
	const allTerms = new Set(matchedTerms.flatMap(s => [...s]));

	interface NoteAgg { full: { block: number; score: number }[]; partial: Float64Array }
	const notes = new Map<number, NoteAgg>();
	for (const b of touched) {
		const block = index.blocks[b];
		if (!block) continue;
		let agg = notes.get(block.note);
		if (!agg) notes.set(block.note, (agg = { full: [], partial: new Float64Array(n) }));
		let all = true;
		for (let i = 0; i < n; i++) {
			const v = scores[b * n + i] ?? 0;
			if (v === 0) all = false;
			if (v > (agg.partial[i] ?? 0)) agg.partial[i] = v;
		}
		if (all) agg.full.push({ block: b, score: blockSum(b) * nearness(block.seq, termToWord, n) });
	}

	const hits: Hit[] = [];
	for (const [id, agg] of notes) {
		const note = index.notes[id];
		if (!note || !accept(note)) continue;
		// Words that only appear in the title, aliases or folder still count.
		let coversAll = true;
		let partialSum = 0;
		for (let i = 0; i < n; i++) {
			let v = agg.partial[i] ?? 0;
			if (v === 0 && [...(matchedTerms[i] ?? [])].some(t => note.nameWords.has(t))) v = 1;
			if (v === 0) coversAll = false;
			partialSum += v;
		}
		let score: number;
		if (agg.full.length) {
			agg.full.sort((a, b) => b.score - a.score);
			score = (agg.full[0]?.score ?? 0) + 0.15 * agg.full.slice(1, 4).reduce((s, x) => s + x.score, 0);
		} else if (coversAll && n > 1) score = 0.45 * partialSum;
		else continue;
		const blocksForLines = agg.full.length ? agg.full.map(f => f.block) : note.blocks.filter(x => seen[x]).sort((x, y) => blockSum(y) - blockSum(x)).slice(0, 8);
		hits.push({ note, score, titleRanges: [], lineCount: blocksForLines.length, lines: max => contentLines(index, note, blocksForLines, allTerms, max) });
	}
	return hits.sort((a, b) => b.score - a.score);
}

/** 1 for scattered words, up to 2 when the query words sit side by side. */
function nearness(seq: Uint32Array, termToWord: Map<number, number>, n: number): number {
	if (n < 2) return 1;
	const last = new Array<number>(n).fill(-1);
	let bestSpan = Infinity;
	for (let pos = 0; pos < seq.length; pos++) {
		const w = termToWord.get(seq[pos] ?? 0);
		if (w === undefined) continue;
		last[w] = pos;
		if (last.every(x => x >= 0)) bestSpan = Math.min(bestSpan, pos - Math.min(...last) + 1);
	}
	if (!Number.isFinite(bestSpan)) return 1;
	return 1 + 1 / (1 + Math.max(0, bestSpan - n));
}

function contentLines(index: SearchIndex, note: IndexedNote, blocks: number[], terms: Set<string>, max: number): { lines: LineMatch[]; count: number } {
	const hit = (w: string) => terms.has(w);
	const lines: LineMatch[] = [];
	const folded = index.textFold(note);
	for (const b of blocks) {
		const block = index.blocks[b];
		if (!block) continue;
		for (let line = block.start; line <= block.end && lines.length < max; line++) {
			const start = note.lineStarts[line] ?? 0;
			const end = (note.lineStarts[line + 1] ?? folded.length + 1) - 1;
			if (!tokens(folded.slice(start, end)).some(t => hit(t.text))) continue;
			const m = makeLine(note, line, shown => wordRanges(shown, hit));
			if (m) lines.push(m);
		}
		if (lines.length >= max) break;
	}
	// Count matching sections: exact line counts would mean scanning every block.
	return { lines, count: blocks.length };
}

// ── Exact and regex: literal scans over the note text ────────────────────────

export function matchLiteral(index: SearchIndex, pattern: RegExp, accept: Accept, onTitle: (title: string) => Range[]): Hit[] {
	const hits: Hit[] = [];
	for (const note of liveNotes(index, accept)) {
		const titleRanges = onTitle(note.title);
		const lineSet: number[] = [];
		let count = 0;
		pattern.lastIndex = 0;
		const text = note.text;
		let m: RegExpExecArray | null;
		let guard = 0;
		while ((m = pattern.exec(text)) && guard++ < 1000) {
			if (m[0] === '') {
				pattern.lastIndex++;
				continue;
			}
			count++;
			const line = index.lineAt(note, m.index);
			if (lineSet[lineSet.length - 1] !== line) lineSet.push(line);
		}
		if (!count && !titleRanges.length) continue;
		const score = (titleRanges.length ? 50 : 0) + Math.log2(1 + count) * 10 + note.mtime / 1e15;
		const linePattern = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
		const highlight = (shown: string): Range[] => [...shown.matchAll(linePattern)].filter(x => x[0]).map(x => [x.index, x.index + x[0].length] as Range);
		hits.push({
			note,
			score,
			titleRanges,
			lineCount: lineSet.length,
			lines: max => ({ lines: lineSet.slice(0, max * 2).map(l => makeLine(note, l, highlight, false)).filter((x): x is LineMatch => !!x).slice(0, max), count: lineSet.length }),
		});
	}
	return hits.sort((a, b) => b.score - a.score);
}

export function literalPattern(text: string, matchCase: boolean, wholeWord: boolean): RegExp {
	const body = escapeRegExp(text).replace(/\s+/gu, '\\s+');
	return new RegExp(wholeWord ? `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])` : body, matchCase ? 'gu' : 'giu');
}
