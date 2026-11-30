// Parse what the user typed: an optional mode prefix, filters, and the query text.
//   f: files   c: content   w: word prefixes   e: exact   r: regex
//   "quoted text" → exact phrase      /pattern/ → regex
//   path:folder   tag:#tag   -word (exclude notes holding the word)
import type { SearchMode } from './types';

export interface ParsedQuery {
	/** Query text with filters removed. */
	text: string;
	/** Mode forced by a prefix, quotes or slashes. */
	mode?: SearchMode;
	paths: string[];
	tags: string[];
	excludes: string[];
}

const PREFIXES: Record<string, SearchMode> = { f: 'files', c: 'content', w: 'prefix', e: 'exact', r: 'regex', s: 'smart' };

export function parseQuery(raw: string): ParsedQuery {
	let text = raw.trimStart();
	let mode: SearchMode | undefined;
	const prefix = /^([fcwers]):\s*/u.exec(text);
	if (prefix?.[1]) {
		mode = PREFIXES[prefix[1]];
		text = text.slice(prefix[0].length);
	}
	const regex = /^\/(.+)\/$/u.exec(text.trim());
	if (regex?.[1] && !mode) return { text: regex[1], mode: 'regex', paths: [], tags: [], excludes: [] };
	if (mode === 'regex') return { text: text.trim(), mode, paths: [], tags: [], excludes: [] };

	const paths: string[] = [];
	const tags: string[] = [];
	const excludes: string[] = [];
	const kept: string[] = [];
	for (const part of text.match(/"[^"]*"?|\S+/gu) ?? []) {
		const lower = part.toLowerCase();
		if (lower.startsWith('path:') && part.length > 5) paths.push(stripQuotes(part.slice(5)).toLowerCase());
		else if (lower.startsWith('tag:') && part.length > 4) tags.push(part.slice(4).replace(/^#/u, '').toLowerCase());
		else if (part.startsWith('-') && part.length > 1) excludes.push(stripQuotes(part.slice(1)));
		else kept.push(part);
	}
	let body = kept.join(' ');
	const quoted = /^"([^"]+)"?$/u.exec(body);
	if (quoted?.[1] && !mode) {
		mode = 'exact';
		body = quoted[1];
	}
	return { text: body.trim(), mode, paths, tags, excludes };
}

function stripQuotes(s: string): string {
	return s.replace(/^"|"$/gu, '');
}
