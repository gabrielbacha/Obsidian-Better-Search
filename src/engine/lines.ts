// Build the result lines shown under a note: Markdown stripped, matches
// highlighted, long lines clipped around the match, heading breadcrumb added.
import type { IndexedNote } from './search-index';
import { clip, displayLine, mergeRanges } from './text';
import type { LineMatch, Range } from './types';

interface Heading {
	line: number;
	level: number;
	text: string;
}

const headingCache = new WeakMap<IndexedNote, Heading[]>();

function headingList(note: IndexedNote): Heading[] {
	let list = headingCache.get(note);
	if (!list) {
		list = [];
		let fenced = false;
		note.lines.forEach((line, i) => {
			if (/^\s*(```|~~~)/u.test(line)) fenced = !fenced;
			const m = fenced ? null : /^(#{1,6})\s+(.*)$/u.exec(line);
			if (m?.[1] && m[2] !== undefined) list?.push({ line: i, level: m[1].length, text: displayLine(m[2]).replace(/^#+\s*/u, '') });
		});
		headingCache.set(note, list);
	}
	return list;
}

/** Headings that contain `line`, outermost first. A heading line has itself excluded. */
export function headingsAbove(note: IndexedNote, line: number): string[] {
	const stack: Heading[] = [];
	for (const h of headingList(note)) {
		if (h.line >= line) break;
		while (stack.length && (stack[stack.length - 1]?.level ?? 0) >= h.level) stack.pop();
		stack.push(h);
	}
	return stack.map(h => h.text);
}

/**
 * A result line, or undefined when the displayed text has nothing to
 * highlight (for example the match was inside a stripped link target).
 */
export function makeLine(note: IndexedNote, line: number, highlight: (shown: string) => Range[], requireHit = true): LineMatch | undefined {
	const shown = displayLine(note.lines[line] ?? '');
	const ranges = mergeRanges(highlight(shown));
	if (requireHit && !ranges.length) return undefined;
	const clipped = clip(shown, ranges);
	return { line, text: clipped.text, ranges: clipped.ranges, headings: headingsAbove(note, line) };
}
