// Entry point of the search engine: parse the query, pick the mode, apply
// filters, run the matcher(s) and shape the results.
import { scoreItem } from './fuzzy-scorer';
import { type Accept, type Hit, literalPattern, matchContent, matchFiles, matchLiteral, matchPrefix } from './matchers';
import { parseQuery, type ParsedQuery } from './query';
import { SearchIndex } from './search-index';
import { fold } from './text';
import { DEFAULT_OPTIONS, type NoteInput, type NoteResult, type Range, type SearchOptions, type SearchResponse } from './types';

/** Reciprocal rank fusion constant and per-matcher weights for Smart mode. */
const RRF_K = 10;
const WEIGHT = { title: 1.6, path: 0.6, prefix: 1.2, content: 1.0, phrase: 0.8 };
const FUSE_DEPTH = 80;

export class SearchEngine {
	readonly index = new SearchIndex();

	upsert(note: NoteInput): void {
		this.index.upsert(note);
	}

	remove(path: string): void {
		this.index.remove(path);
	}

	rename(oldPath: string, note: NoteInput): void {
		this.index.rename(oldPath, note);
	}

	search(raw: string, partial: Partial<SearchOptions> = {}): SearchResponse {
		const started = now();
		const options = { ...DEFAULT_OPTIONS, ...partial };
		const parsed = parseQuery(raw);
		const mode = parsed.mode ?? options.mode;
		const accept = makeAccept(this.index, parsed, options);
		const demoted = demotedFolders(options.lowPriority, parsed.paths, options.folder);
		if (!parsed.text) {
			// Filters alone ("ext:pdf", "path:books") list every file they let through, newest first.
			if (!parsed.exts.length && !parsed.paths.length && !parsed.tags.length) return { results: [], total: 0, ms: 0 };
			return this.shape(demote(this.listAll(accept), demoted), options, started);
		}

		let hits: Hit[];
		try {
			switch (mode) {
				case 'files':
					hits = matchFiles(this.index, parsed.text, accept);
					break;
				case 'prefix':
					hits = matchPrefix(this.index, parsed.text, accept);
					break;
				case 'content':
					hits = matchContent(this.index, parsed.text, accept, options.wholeWord);
					break;
				case 'exact': {
					const pattern = literalPattern(parsed.text, options.matchCase, options.wholeWord);
					hits = matchLiteral(this.index, pattern, accept, title => ranges(title, pattern));
					break;
				}
				case 'regex': {
					const pattern = new RegExp(parsed.text, options.matchCase ? 'gmu' : 'gimu');
					hits = matchLiteral(this.index, pattern, accept, title => ranges(title, pattern));
					break;
				}
				default:
					hits = this.smart(parsed.text, accept, options);
			}
		} catch (e) {
			return { results: [], total: 0, ms: elapsed(started), error: e instanceof Error ? e.message : String(e) };
		}

		return this.shape(demote(hits, demoted), options, started);
	}

	private listAll(accept: Accept): Hit[] {
		const hits: Hit[] = [];
		for (const note of this.index.notes) {
			if (note && accept(note)) hits.push({ note, score: 0, titleRanges: [], lineCount: 0, lines: () => ({ lines: [], count: 0 }) });
		}
		return hits.sort((a, b) => b.note.mtime - a.note.mtime || a.note.path.localeCompare(b.note.path));
	}

	private shape(hits: Hit[], options: SearchOptions, started: number): SearchResponse {
		const results: NoteResult[] = hits.slice(0, options.limit).map(h => {
			const { lines, count } = h.lines(options.linesPerNote);
			return {
				path: h.note.path,
				title: h.note.title,
				folder: h.note.folder,
				score: h.score,
				titleRanges: h.titleRanges,
				alias: h.alias,
				lines,
				matchCount: count,
			};
		});
		return { results, total: hits.length, ms: elapsed(started) };
	}

	/** Fuse title, word-prefix and content rankings; a literal phrase adds a bonus. */
	private smart(text: string, accept: Accept, options: SearchOptions): Hit[] {
		const files = matchFiles(this.index, text, accept).slice(0, FUSE_DEPTH);
		const prefix = matchPrefix(this.index, text, accept).slice(0, FUSE_DEPTH);
		// One or two letters: titles only, content would match almost everything.
		const content = text.replace(/\s/gu, '').length < 3 ? [] : matchContent(this.index, text, accept, options.wholeWord).slice(0, FUSE_DEPTH);

		const fused = new Map<number, Fused>();
		const add = (list: Hit[], weight: (h: Hit) => number, keepTitle: boolean) =>
			list.forEach((hit, rank) => {
				const id = hit.note.id;
				const entry = fused.get(id) ?? { hit, score: 0, lineCount: 0, titleRanges: [] };
				entry.score += weight(hit) / (RRF_K + rank);
				if (keepTitle && !entry.titleRanges.length && hit.titleRanges.length) entry.titleRanges = hit.titleRanges;
				if (keepTitle && !entry.alias && hit.alias) entry.alias = hit.alias;
				fused.set(id, entry);
			});
		add(files, h => (scoreItem(h.note.title, h.note.folder, text).viaPath ? WEIGHT.path : WEIGHT.title), true);
		add(prefix, () => WEIGHT.prefix, true);
		add(content, () => WEIGHT.content, false);

		// Prefer content lines, then word-prefix lines, for the result preview.
		for (const list of [prefix, content]) for (const h of list) {
			const entry = fused.get(h.note.id);
			if (entry && h.lineCount) {
				entry.lines = h.lines;
				entry.lineCount = h.lineCount;
			}
		}

		const words = text.trim().split(/\s+/u);
		if (words.length > 1) {
			// Notes holding the literal phrase form one more ranking, by how often they use it.
			const phrase = fold(text.trim()).replace(/\s+/gu, ' ');
			const counted: { entry: Fused; count: number }[] = [];
			for (const entry of fused.values()) {
				const body = this.index.textFold(entry.hit.note);
				let count = 0;
				for (let at = body.indexOf(phrase); at >= 0 && count < 50; at = body.indexOf(phrase, at + phrase.length)) count++;
				if (count) counted.push({ entry, count });
			}
			counted.sort((a, b) => b.count - a.count).forEach(({ entry }, rank) => (entry.score += WEIGHT.phrase / (RRF_K + rank)));
		}

		return [...fused.values()]
			.sort((a, b) => b.score - a.score || b.hit.note.mtime - a.hit.note.mtime)
			.map(e => ({ note: e.hit.note, score: e.score, titleRanges: e.titleRanges, alias: e.alias, lineCount: e.lineCount, lines: e.lines ?? (() => ({ lines: [], count: 0 })) }));
	}
}

interface Fused {
	hit: Hit;
	score: number;
	lines?: Hit['lines'];
	lineCount: number;
	titleRanges: Range[];
	alias?: Hit['alias'];
}

/**
 * The low-priority folders that apply to this search. A folder the search
 * itself points into (a `path:` filter or the searched folder) is not demoted.
 */
export function demotedFolders(lowPriority: string[], paths: string[], folder: string): string[] {
	const asked = [...paths, folder.toLowerCase()].filter(Boolean);
	return lowPriority.filter(f => f && !asked.some(p => p === f || p.startsWith(f + '/')));
}

/** Moves hits inside a demoted folder after all others, keeping each group's order. */
function demote(hits: Hit[], folders: string[]): Hit[] {
	if (!folders.length) return hits;
	const inside = (path: string) => {
		const lower = path.toLowerCase();
		return folders.some(f => lower.startsWith(f + '/'));
	};
	const kept: Hit[] = [];
	const later: Hit[] = [];
	for (const hit of hits) (inside(hit.note.path) ? later : kept).push(hit);
	return later.length ? [...kept, ...later] : hits;
}

function ranges(text: string, pattern: RegExp): Range[] {
	const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
	return [...text.matchAll(global)].filter(m => m[0]).map(m => [m.index, m.index + m[0].length] as Range);
}

function makeAccept(index: SearchIndex, q: ParsedQuery, options: SearchOptions): Accept {
	const folderPrefix = options.folder ? `${options.folder.replace(/\/$/u, '')}/` : '';
	const excludes = q.excludes.map(e => fold(e));
	return note => {
		if (q.exts.length ? !q.exts.includes(note.ext) : note.attachment && !options.attachments) return false;
		if (folderPrefix && !note.path.startsWith(folderPrefix)) return false;
		if (q.paths.length && !q.paths.every(p => note.path.toLowerCase().includes(p))) return false;
		if (q.tags.length && !q.tags.every(t => note.tags.some(nt => nt === t || nt.startsWith(`${t}/`)))) return false;
		if (excludes.length && excludes.some(e => index.textFold(note).includes(e) || fold(note.title).includes(e))) return false;
		return true;
	};
}

function now(): number {
	return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function elapsed(start: number): number {
	return Math.round((now() - start) * 10) / 10;
}
