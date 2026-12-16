// In-memory index: notes split into blocks (paragraphs and heading sections),
// a catalog of every word, and per-word postings of the blocks that hold it.
// Updates are incremental: a changed note's old blocks are marked dead and
// the postings are compacted once enough of them are dead.
import { fold, tokens } from './text';
import { DOCUMENT_EXTENSIONS, extensionOf, type NoteInput } from './types';

export interface IndexedNote {
	id: number;
	path: string;
	title: string;
	titleFold: string;
	folder: string;
	/** Lower-case file extension. */
	ext: string;
	/** Not a note, canvas or base: found by its name only, and by default only with `ext:`. */
	attachment: boolean;
	aliases: string[];
	tags: string[];
	mtime: number;
	text: string;
	lines: string[];
	/** Character offset of each line in `text`. */
	lineStarts: number[];
	/** First line after the front matter. */
	bodyStart: number;
	blocks: number[];
	/** Folded words of title, aliases and path, for content queries that name the note. */
	nameWords: Set<string>;
	foldCache?: string;
}

export interface Block {
	note: number;
	/** First and last line, inclusive. */
	start: number;
	end: number;
	/** Term ids in reading order. */
	seq: Uint32Array;
	alive: boolean;
}

export class SearchIndex {
	notes: (IndexedNote | undefined)[] = [];
	byPath = new Map<string, number>();
	private freeIds: number[] = [];

	blocks: Block[] = [];
	private deadBlocks = 0;

	termIds = new Map<string, number>();
	termText: string[] = [];
	/** Live blocks holding each term. */
	df: number[] = [];
	/** Per term: block ids and term frequency, as pairs [block, tf, block, tf, …]. */
	postings: number[][] = [];
	private sortedTerms: number[] | null = null;

	/** Bumped on every change, so caches keyed on it go stale. */
	version = 0;
	liveBlocks = 0;
	totalBlockLength = 0;

	get noteCount(): number {
		return this.byPath.size;
	}

	upsert(input: NoteInput): void {
		this.remove(input.path);
		const id = this.freeIds.pop() ?? this.notes.length;
		const lines = input.text.split('\n');
		const lineStarts: number[] = [];
		let offset = 0;
		for (const line of lines) {
			lineStarts.push(offset);
			offset += line.length + 1;
		}
		const slash = input.path.lastIndexOf('/');
		const folder = slash >= 0 ? input.path.slice(0, slash) : '';
		const aliases = input.aliases ?? [];
		const ext = extensionOf(input.path);
		const note: IndexedNote = {
			id,
			path: input.path,
			title: input.title,
			titleFold: fold(input.title),
			folder,
			ext,
			attachment: !DOCUMENT_EXTENSIONS.includes(ext),
			aliases,
			tags: (input.tags ?? []).map(t => t.replace(/^#/u, '').toLowerCase()),
			mtime: input.mtime,
			text: input.text,
			lines,
			lineStarts,
			bodyStart: frontMatterEnd(lines),
			blocks: [],
			nameWords: new Set(tokens(fold([input.title, ...aliases, folder].join(' '))).map(t => t.text)),
		};
		this.notes[id] = note;
		this.byPath.set(input.path, id);
		for (const [start, end] of splitBlocks(lines, note.bodyStart)) this.addBlock(note, start, end);
		this.version++;
	}

	remove(path: string): void {
		const id = this.byPath.get(path);
		if (id === undefined) return;
		const note = this.notes[id];
		if (note) {
			for (const b of note.blocks) this.killBlock(b);
		}
		this.notes[id] = undefined;
		this.byPath.delete(path);
		this.freeIds.push(id);
		this.version++;
		if (this.deadBlocks > 2000 && this.deadBlocks > this.liveBlocks / 3) this.compact();
	}

	rename(oldPath: string, input: NoteInput): void {
		this.remove(oldPath);
		this.upsert(input);
	}

	get(path: string): IndexedNote | undefined {
		const id = this.byPath.get(path);
		return id === undefined ? undefined : this.notes[id];
	}

	/** Folded note text, computed on first use. */
	textFold(note: IndexedNote): string {
		return (note.foldCache ??= fold(note.text));
	}

	/** Line number that holds a character offset. */
	lineAt(note: IndexedNote, offset: number): number {
		const starts = note.lineStarts;
		let lo = 0;
		let hi = starts.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if ((starts[mid] ?? 0) <= offset) lo = mid;
			else hi = mid - 1;
		}
		return lo;
	}

	/** Term ids sorted by text, for prefix lookups. */
	sorted(): number[] {
		if (!this.sortedTerms) {
			this.sortedTerms = this.termText.map((_, i) => i).filter(i => (this.df[i] ?? 0) > 0);
			this.sortedTerms.sort((a, b) => ((this.termText[a] ?? '') < (this.termText[b] ?? '') ? -1 : 1));
		}
		return this.sortedTerms;
	}

	private term(word: string): number {
		let id = this.termIds.get(word);
		if (id === undefined) {
			id = this.termText.length;
			this.termIds.set(word, id);
			this.termText.push(word);
			this.df.push(0);
			this.postings.push([]);
			this.sortedTerms = null;
		}
		return id;
	}

	private addBlock(note: IndexedNote, start: number, end: number): void {
		const text = fold(note.lines.slice(start, end + 1).join('\n'));
		const ids = tokens(text).map(t => this.term(t.text));
		if (!ids.length) return;
		const blockId = this.blocks.length;
		this.blocks.push({ note: note.id, start, end, seq: Uint32Array.from(ids), alive: true });
		note.blocks.push(blockId);
		const tf = new Map<number, number>();
		for (const t of ids) tf.set(t, (tf.get(t) ?? 0) + 1);
		for (const [t, count] of tf) {
			if ((this.df[t] ?? 0) === 0) this.sortedTerms = null;
			this.df[t] = (this.df[t] ?? 0) + 1;
			this.postings[t]?.push(blockId, count);
		}
		this.liveBlocks++;
		this.totalBlockLength += ids.length;
	}

	private killBlock(blockId: number): void {
		const block = this.blocks[blockId];
		if (!block?.alive) return;
		block.alive = false;
		const seen = new Set<number>();
		for (const t of block.seq) {
			if (seen.has(t)) continue;
			seen.add(t);
			this.df[t] = (this.df[t] ?? 1) - 1;
			if (this.df[t] === 0) this.sortedTerms = null;
		}
		this.liveBlocks--;
		this.deadBlocks++;
		this.totalBlockLength -= block.seq.length;
	}

	/** Drop dead blocks from every posting list. Block ids stay stable. */
	private compact(): void {
		for (let t = 0; t < this.postings.length; t++) {
			const list = this.postings[t];
			if (!list?.length) continue;
			const kept: number[] = [];
			for (let i = 0; i < list.length; i += 2) {
				const b = list[i] ?? 0;
				if (this.blocks[b]?.alive) kept.push(b, list[i + 1] ?? 1);
			}
			this.postings[t] = kept;
		}
		for (const block of this.blocks) if (!block.alive) block.seq = new Uint32Array(0);
		this.deadBlocks = 0;
	}
}

function frontMatterEnd(lines: string[]): number {
	if (lines[0]?.trim() !== '---') return 0;
	for (let i = 1; i < lines.length; i++) if (lines[i]?.trim() === '---') return i + 1;
	return 0;
}

/**
 * Split note lines into blocks: a heading starts a new block and a blank
 * line ends one. Very long blocks are cut every 40 lines.
 */
export function splitBlocks(lines: string[], from: number): [number, number][] {
	const out: [number, number][] = [];
	let start = -1;
	const close = (end: number) => {
		if (start >= 0 && end >= start) out.push([start, end]);
		start = -1;
	};
	for (let i = from; i < lines.length; i++) {
		const line = lines[i] ?? '';
		if (!line.trim()) {
			close(i - 1);
			continue;
		}
		if (/^#{1,6}\s/u.test(line)) close(i - 1);
		if (start < 0) start = i;
		if (i - start >= 39) close(i);
	}
	close(lines.length - 1);
	return out;
}
