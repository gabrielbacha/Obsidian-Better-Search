// Feeds the vault's files to the search worker and keeps the index current:
// notes, canvases and bases with their text, other files (attachments) by
// name only. Obsidian's own "Excluded files" setting decides what is
// left out, so exclusions have one owner.
import { type App, type CachedMetadata, type Component, getAllTags, type TAbstractFile, TFile, parseFrontMatterAliases } from 'obsidian';
import { canvasText } from '../engine/canvas-text';
import type { NoteInput } from '../engine/types';
import type { SearchClient } from '../worker/client';

const BATCH = 100;

export class VaultIndexer {
	/** Notes found at startup; 0 until the first scan starts. */
	total = 0;
	ready = false;
	onProgress: () => void = () => {};

	constructor(private app: App, private client: SearchClient) {}

	/** Index every note, then follow changes. Events register on `owner`. */
	async start(owner: Component): Promise<void> {
		const files = this.app.vault.getFiles().filter(f => !this.skip(f));
		this.total = files.length;
		this.onProgress();
		for (let i = 0; i < files.length; i += BATCH) {
			const batch = await Promise.all(files.slice(i, i + BATCH).map(f => this.read(f)));
			this.client.upsert(batch.filter((n): n is NoteInput => !!n));
			// Let Obsidian breathe between batches during startup.
			await sleep(0);
		}
		this.ready = true;
		this.onProgress();

		owner.registerEvent(this.app.metadataCache.on('changed', (file, data, cache) => void this.update(file, data, cache)));
		// Obsidian parses only Markdown, so 'changed' never fires for other files.
		const other = (file: TAbstractFile) => {
			if (file instanceof TFile && file.extension !== 'md') void this.reread(file);
		};
		owner.registerEvent(this.app.vault.on('create', other));
		owner.registerEvent(this.app.vault.on('modify', other));
		owner.registerEvent(this.app.vault.on('delete', file => file instanceof TFile && this.client.remove(file.path)));
		owner.registerEvent(this.app.vault.on('rename', (file, oldPath) => void this.renamed(file, oldPath)));
	}

	private skip(file: TFile): boolean {
		// isUserIgnored backs Settings › Files and links › Excluded files; it is
		// not in the public typings yet, so call it only when present.
		const cache = this.app.metadataCache as unknown as { isUserIgnored?: (path: string) => boolean };
		return cache.isUserIgnored?.(file.path) === true;
	}

	private async reread(file: TFile): Promise<void> {
		if (this.skip(file)) return this.client.remove(file.path);
		const n = await this.read(file);
		if (n) this.client.upsert([n]);
	}

	private async update(file: TFile, text: string, cache: CachedMetadata): Promise<void> {
		if (this.skip(file)) return this.client.remove(file.path);
		this.client.upsert([note(file, text, cache)]);
	}

	private async renamed(file: TAbstractFile, oldPath: string): Promise<void> {
		if (!(file instanceof TFile)) return;
		if (this.skip(file)) return this.client.remove(oldPath);
		const n = await this.read(file);
		if (n) this.client.rename(oldPath, n);
	}

	private async read(file: TFile): Promise<NoteInput | undefined> {
		try {
			if (file.extension === 'md') return note(file, await this.app.vault.cachedRead(file), this.app.metadataCache.getFileCache(file));
			if (file.extension === 'canvas') return note(file, canvasText(await this.app.vault.cachedRead(file)), null);
			// A base is YAML: its view names, filters and formulas are worth finding.
			if (file.extension === 'base') return note(file, await this.app.vault.cachedRead(file), null);
			return note(file, '', null);
		} catch {
			return undefined;
		}
	}
}

function note(file: TFile, text: string, cache: CachedMetadata | null): NoteInput {
	return {
		path: file.path,
		title: file.extension === 'md' ? file.basename : file.name,
		text,
		mtime: file.stat.mtime,
		aliases: parseFrontMatterAliases(cache?.frontmatter ?? null) ?? [],
		tags: cache ? (getAllTags(cache) ?? []) : [],
	};
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => window.setTimeout(resolve, ms));
}
