// Text helpers shared by every matcher.
import type { Range } from './types';

/**
 * Lowercase and strip diacritics while keeping the string length, so
 * positions found in the folded text are valid in the original text.
 */
export function fold(s: string, matchCase = false): string {
	let base = matchCase ? s : s.toLowerCase();
	// A few characters (for example 'İ') lowercase to two code units.
	if (base.length !== s.length) base = s.replace(/./gsu, ch => (ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch));
	return base.replace(/[\u0080-\u{10FFFF}]/gu, ch => {
		if (ch.length !== 1) return ch;
		const c = ch.normalize('NFD')[0] ?? ch;
		return c.length === 1 ? c : ch;
	});
}

const WORD = /[\p{L}\p{N}]+/gu;

export interface Token {
	text: string;
	start: number;
}

/** Words of a folded string with their positions. */
export function tokens(folded: string): Token[] {
	const out: Token[] = [];
	for (const m of folded.matchAll(WORD)) out.push({ text: m[0], start: m.index });
	return out;
}

/** Word list of raw text, folded. */
export function words(s: string): string[] {
	return fold(s).match(WORD) ?? [];
}

/** Markdown line as a reader sees it. */
export function displayLine(line: string): string {
	return line
		.replace(/^\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+(?:\[.\]\s+)?|\d+[.)]\s+)?/u, '')
		.replace(/!\[\[[^\]]*\]\]/gu, '')
		.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/gu, '$2')
		.replace(/\[\[([^\]]*)\]\]/gu, '$1')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1')
		.replace(/<[^>]+>/gu, '')
		.replace(/(\*\*|__|~~|==|`)/gu, '')
		.replace(/(^|[^\w*])\*(\S[^*]*)\*/gu, '$1$2')
		.trim();
}

/** Ranges of every word in `text` whose folded form satisfies `hit`. */
export function wordRanges(text: string, hit: (word: string) => boolean): Range[] {
	const out: Range[] = [];
	for (const t of tokens(fold(text))) if (hit(t.text)) out.push([t.start, t.start + t.text.length]);
	return out;
}

/** Merge overlapping or touching ranges, sorted. */
export function mergeRanges(ranges: Range[]): Range[] {
	const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
	const out: Range[] = [];
	for (const r of sorted) {
		const last = out[out.length - 1];
		if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
		else out.push([r[0], r[1]]);
	}
	return out;
}

/**
 * Cut a long line to a window around its first range, so the match is
 * visible in the result list. Ranges are shifted to the new text.
 */
export function clip(text: string, ranges: Range[], width = 180): { text: string; ranges: Range[] } {
	if (text.length <= width) return { text, ranges };
	const first = ranges[0]?.[0] ?? 0;
	let start = Math.max(0, first - Math.floor(width / 3));
	const space = text.lastIndexOf(' ', start);
	if (space > start - 20 && space > 0) start = space + 1;
	const end = Math.min(text.length, start + width);
	const prefix = start > 0 ? '… ' : '';
	const suffix = end < text.length ? ' …' : '';
	const shift = prefix.length - start;
	return {
		text: prefix + text.slice(start, end) + suffix,
		ranges: ranges.filter(r => r[0] >= start && r[1] <= end).map(r => [r[0] + shift, r[1] + shift] as Range),
	};
}

export function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}
