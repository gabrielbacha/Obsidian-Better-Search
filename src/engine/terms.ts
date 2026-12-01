// Expand one query word to the vault words it should match, each with a weight:
//   exact word 1.0 · word starting with it · letters in order ("cognitve" →
//   "cognitive") · one or two edits, swapped neighbours count as one ("conecpt" → "concept").
import type { SearchIndex } from './search-index';

export interface Expansion {
	term: number;
	weight: number;
}

const MAX_EXPANSIONS = 80;

/** Edit distance with adjacent swaps (optimal string alignment), stopping above `max`. */
export function editDistance(a: string, b: string, max: number): number {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	const m = a.length;
	const n = b.length;
	let prev2 = new Array<number>(n + 1).fill(0);
	let prev = Array.from({ length: n + 1 }, (_, j) => j);
	for (let i = 1; i <= m; i++) {
		const cur = new Array<number>(n + 1).fill(0);
		cur[0] = i;
		let rowMin = i;
		for (let j = 1; j <= n; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			let v = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, (prev2[j - 2] ?? 0) + 1);
			cur[j] = v;
			if (v < rowMin) rowMin = v;
		}
		if (rowMin > max) return max + 1;
		prev2 = prev;
		prev = cur;
	}
	return prev[n] ?? max + 1;
}

/** True when every letter of `q` appears in `t` in order. */
export function isSubsequence(q: string, t: string): boolean {
	let i = 0;
	for (let j = 0; j < t.length && i < q.length; j++) if (t[j] === q[i]) i++;
	return i === q.length;
}

/** Live terms that start with `word`, by binary search over the sorted catalog. */
export function prefixRange(index: SearchIndex, word: string): number[] {
	const sorted = index.sorted();
	const text = index.termText;
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if ((text[sorted[mid] ?? 0] ?? '') < word) lo = mid + 1;
		else hi = mid;
	}
	const out: number[] = [];
	for (let i = lo; i < sorted.length; i++) {
		const id = sorted[i] ?? 0;
		if (!(text[id] ?? '').startsWith(word)) break;
		out.push(id);
	}
	return out;
}

const cache = new Map<string, Expansion[]>();
let cacheVersion = -1;

/**
 * Vault words for one folded query word. With `exactOnly`, only the word
 * itself (whole-word toggle or quoted text).
 */
export function expand(index: SearchIndex, word: string, exactOnly = false): Expansion[] {
	if (cacheVersion !== index.version) {
		cache.clear();
		cacheVersion = index.version;
	}
	const key = `${exactOnly ? '=' : '~'}${word}`;
	const hit = cache.get(key);
	if (hit) return hit;

	const best = new Map<number, number>();
	const offer = (term: number, weight: number) => {
		if ((index.df[term] ?? 0) > 0 && weight > (best.get(term) ?? 0)) best.set(term, weight);
	};
	const exact = index.termIds.get(word);
	if (exact !== undefined) offer(exact, 1);
	if (!exactOnly) {
		if (word.length >= 2) {
			let prefixes = prefixRange(index, word);
			// Two letters start thousands of words: keep the most common ones.
			if (word.length === 2) prefixes = prefixes.sort((a, b) => (index.df[b] ?? 0) - (index.df[a] ?? 0)).slice(0, 25);
			for (const t of prefixes) {
				const len = index.termText[t]?.length ?? 1;
				offer(t, 0.9 * Math.pow(word.length / len, 0.25));
			}
		}
		if (word.length >= 3) {
			// Three letters: only dropped letters ("wrk" → "work"), with the same
			// first letter and at most two letters missing. One edit is too loose
			// at that length ("the" → "she").
			const short = word.length === 3;
			const maxEdits = word.length >= 8 ? 2 : 1;
			const maxMissing = short ? 2 : 4;
			const text = index.termText;
			for (let t = 0; t < text.length; t++) {
				if ((index.df[t] ?? 0) === 0) continue;
				const term = text[t] ?? '';
				const diff = term.length - word.length;
				if (!short && diff >= -maxEdits && diff <= maxEdits) {
					if (term[0] === word[0] || term[1] === word[1]) {
						const d = editDistance(word, term, maxEdits);
						if (d > 0 && d <= maxEdits) offer(t, d === 1 ? 0.7 : 0.45);
					}
				}
				if (diff > 0 && diff <= maxMissing && term[0] === word[0] && isSubsequence(word, term)) offer(t, 0.6 * (word.length / term.length));
			}
		}
	}
	const out = [...best].map(([term, weight]) => ({ term, weight }));
	out.sort((a, b) => b.weight - a.weight || (index.df[b.term] ?? 0) - (index.df[a.term] ?? 0));
	const result = out.slice(0, MAX_EXPANSIONS);
	cache.set(key, result);
	return result;
}
