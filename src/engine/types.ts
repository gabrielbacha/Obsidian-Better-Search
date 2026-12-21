// Shared types for the search engine. The engine is pure: no Obsidian imports,
// so it runs in a Web Worker inside Obsidian and in Node for tests and the bench.

/** One note as the host hands it to the engine. */
export interface NoteInput {
	path: string;
	/** File name: without extension for Markdown, with it for other files ("Board.canvas"). */
	title: string;
	text: string;
	mtime: number;
	aliases?: string[];
	tags?: string[];
}

/** File types searched by default. Other files (PDFs, images…) are attachments: searched by name only. */
export const DOCUMENT_EXTENSIONS: readonly string[] = ['md', 'canvas', 'base'];

/** Lower-case extension of a path, '' when it has none. */
export function extensionOf(path: string): string {
	const name = path.slice(path.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export type SearchMode = 'smart' | 'files' | 'content' | 'prefix' | 'exact' | 'regex';

export const SEARCH_MODES: readonly SearchMode[] = ['smart', 'exact', 'files', 'content', 'prefix', 'regex'];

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
	/** Include attachments in every search, not only in searches that name an `ext:`. */
	attachments: boolean;
	/** Folders whose notes rank after all others (lowercase, no surrounding slashes). */
	lowPriority: string[];
}

export const DEFAULT_OPTIONS: SearchOptions = {
	mode: 'smart',
	matchCase: false,
	wholeWord: false,
	folder: '',
	limit: 60,
	linesPerNote: 5,
	attachments: false,
	lowPriority: [],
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
