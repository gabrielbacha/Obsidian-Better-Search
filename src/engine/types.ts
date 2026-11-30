// Shared types for the search engine. The engine is pure: no Obsidian imports,
// so it runs in a Web Worker inside Obsidian and in Node for tests and the bench.

/** One note as the host hands it to the engine. */
export interface NoteInput {
	path: string;
	/** File name without extension. */
	title: string;
	text: string;
	mtime: number;
	aliases?: string[];
	tags?: string[];
}

export type SearchMode = 'smart' | 'files' | 'content' | 'prefix' | 'exact' | 'regex';

export const SEARCH_MODES: readonly SearchMode[] = ['smart', 'files', 'content', 'prefix', 'exact', 'regex'];

export interface SearchOptions {
	mode: SearchMode;
	matchCase: boolean;
	wholeWord: boolean;
	/** Only notes whose path starts with this folder ('' = whole vault). */
	folder: string;
	/** Maximum notes returned. */
	limit: number;
	/** Maximum matching lines kept per note. */
	linesPerNote: number;
}

export const DEFAULT_OPTIONS: SearchOptions = {
	mode: 'smart',
	matchCase: false,
	wholeWord: false,
	folder: '',
	limit: 60,
	linesPerNote: 5,
};

/** A [start, end) character range inside a displayed string. */
export type Range = [number, number];

export interface LineMatch {
	/** 0-based line number in the note file. */
	line: number;
	/** Line as shown: Markdown syntax stripped, trimmed, possibly shortened. */
	text: string;
	ranges: Range[];
	/** Headings above the line, outermost first. */
	headings: string[];
}

export interface NoteResult {
	path: string;
	title: string;
	folder: string;
	score: number;
	/** Matched characters in the title. */
	titleRanges: Range[];
	/** Set when the match was on an alias, not the file name. */
	alias?: { text: string; ranges: Range[] };
	lines: LineMatch[];
	/** Total matching lines in the note (lines may be capped). */
	matchCount: number;
}

export interface SearchResponse {
	results: NoteResult[];
	/** Notes that matched before the limit was applied. */
	total: number;
	ms: number;
	/** Set when the query cannot run, for example an invalid regex. */
	error?: string;
}
