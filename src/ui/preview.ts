// Live preview of the selected result: the section around the match,
// rendered by Obsidian's own Markdown renderer, scrolled to the match line,
// with the query's matches highlighted.
import { type App, Component, MarkdownRenderer, TFile } from 'obsidian';
import { fold } from '../engine/text';
import type { LineMatch, NoteResult } from '../engine/types';

/** Types Obsidian can draw in an embed. */
const EMBEDDABLE = new Set(['canvas', 'base', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'mp3', 'wav', 'm4a', 'ogg', 'flac', 'mp4', 'webm', 'mov', 'ogv']);
const BEFORE = 30;
const AFTER = 90;
const LINE_PREFIX = /^\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+(?:\[.\]\s+)?|\d+[.)]\s+)?/u;

export class Preview {
	private child: Component | null = null;
	private timer = 0;
	private token = 0;
	readonly el: HTMLElement;

	constructor(private app: App, parent: HTMLElement, private owner: Component) {
		this.el = parent.createDiv({ cls: 'bsearch-preview markdown-rendered' });
		this.clear();
	}

	clear(message = 'Select a result to preview it.'): void {
		this.unloadChild();
		this.el.empty();
		this.el.createDiv({ cls: 'bsearch-preview-empty', text: message });
	}

	/** Show a note, debounced so arrowing through results stays smooth. */
	show(result: NoteResult, line: LineMatch | undefined, words: string[]): void {
		window.clearTimeout(this.timer);
		const token = ++this.token;
		this.timer = window.setTimeout(() => void this.render(token, result, line, words), 60);
	}

	destroy(): void {
		window.clearTimeout(this.timer);
		this.unloadChild();
	}

	private unloadChild(): void {
		if (this.child) this.owner.removeChild(this.child);
		this.child = null;
	}

	/**
	 * Canvases, bases, PDFs and images: Obsidian's own embed draws them, the
	 * way `![[file]]` does in a note. Other types get a card with name and size.
	 */
	private async renderEmbed(token: number, result: NoteResult, file: TFile): Promise<void> {
		const body = createDiv();
		const header = body.createDiv({ cls: 'bsearch-preview-header' });
		header.createDiv({ cls: 'bsearch-preview-label', text: 'Preview' });
		header.createDiv({ cls: 'bsearch-preview-title', text: result.title });
		header.createDiv({ cls: 'bsearch-preview-path', text: [result.folder, `${file.extension.toUpperCase()} · ${size(file.stat.size)}`].filter(Boolean).join(' · ') });
		const content = body.createDiv({ cls: 'bsearch-preview-content bsearch-preview-embed' });
		const child = new Component();
		this.owner.addChild(child);
		const embeddable = EMBEDDABLE.has(file.extension.toLowerCase());
		if (embeddable) await MarkdownRenderer.render(this.app, `![[${file.path}]]`, content, '', child);
		if (token !== this.token) {
			this.owner.removeChild(child);
			return;
		}
		if (!embeddable) content.createDiv({ cls: 'bsearch-preview-empty', text: 'No preview for this file type. Press enter to open it.' });
		this.unloadChild();
		this.child = child;
		this.el.empty();
		this.el.appendChild(body);
		this.el.scrollTop = 0;
	}

	private async render(token: number, result: NoteResult, line: LineMatch | undefined, words: string[]): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(result.path);
		if (!(file instanceof TFile)) return this.clear('This note no longer exists.');
		if (file.extension !== 'md') return this.renderEmbed(token, result, file);
		const lines = (await this.app.vault.cachedRead(file)).split('\n');
		if (token !== this.token) return;

		const target = line?.line ?? 0;
		const start = sectionStart(lines, target);
		const end = Math.min(lines.length, target + AFTER);
		const window_ = lines.slice(start, end);
		const rel = target - start;
		if (line && !insideFence(window_, rel)) {
			const raw = window_[rel] ?? '';
			const prefix = LINE_PREFIX.exec(raw)?.[0] ?? '';
			window_[rel] = `${prefix}<span class="bsearch-target"></span>${raw.slice(prefix.length)}`;
		}

		const body = createDiv();
		const header = body.createDiv({ cls: 'bsearch-preview-header' });
		header.createDiv({ cls: 'bsearch-preview-label', text: 'Preview' });
		header.createDiv({ cls: 'bsearch-preview-title', text: result.title });
		if (result.folder) header.createDiv({ cls: 'bsearch-preview-path', text: result.folder });
		if (start > 0) body.createDiv({ cls: 'bsearch-preview-gap', text: `${start} lines above` });
		const content = body.createDiv({ cls: 'bsearch-preview-content' });

		const child = new Component();
		this.owner.addChild(child);
		await MarkdownRenderer.render(this.app, window_.join('\n'), content, result.path, child);
		if (token !== this.token) {
			this.owner.removeChild(child);
			return;
		}
		if (end < lines.length) body.createDiv({ cls: 'bsearch-preview-gap', text: `${lines.length - end} lines below` });

		this.unloadChild();
		this.child = child;
		this.el.empty();
		this.el.appendChild(body);
		highlight(content, words);
		const marker = content.querySelector('.bsearch-target');
		const block = marker?.closest('p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, pre');
		block?.addClass('bsearch-target-block');
		(block ?? marker)?.scrollIntoView({ block: 'center' });
		if (!line) this.el.scrollTop = 0;
	}
}

/** Bytes as "820 KB" or "3.4 MB". */
function size(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Start at the heading above the line when it is close, else a fixed margin above. */
function sectionStart(lines: string[], target: number): number {
	for (let i = target; i >= Math.max(0, target - BEFORE); i--) if (/^#{1,6}\s/u.test(lines[i] ?? '')) return i;
	return Math.max(0, target - BEFORE);
}

function insideFence(lines: string[], upTo: number): boolean {
	let open = false;
	for (let i = 0; i < upTo; i++) if (/^\s*(```|~~~)/u.test(lines[i] ?? '')) open = !open;
	return open;
}

/** Wrap every occurrence of the words in text nodes with a highlight span. */
function highlight(root: HTMLElement, words: string[]): void {
	const needles = [...new Set(words.map(w => fold(w)).filter(w => w.length >= 2))].sort((a, b) => b.length - a.length);
	if (!needles.length) return;
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const nodes: Text[] = [];
	while (walker.nextNode()) nodes.push(walker.currentNode as Text);
	for (const node of nodes) {
		const text = node.data;
		const folded = fold(text);
		const hits: [number, number][] = [];
		for (const n of needles) {
			let at = folded.indexOf(n);
			while (at >= 0) {
				// Word starts only, so "is" does not light up inside "This".
				const wordStart = at === 0 || !/[\p{L}\p{N}]/u.test(folded[at - 1] ?? '');
				if (wordStart && !hits.some(([s, e]) => at < e && at + n.length > s)) hits.push([at, at + n.length]);
				at = folded.indexOf(n, at + n.length);
			}
		}
		if (!hits.length) continue;
		hits.sort((a, b) => a[0] - b[0]);
		const frag = createFragment();
		let pos = 0;
		for (const [s, e] of hits) {
			frag.append(text.slice(pos, s));
			frag.createSpan({ cls: 'bsearch-preview-hl', text: text.slice(s, e) });
			pos = e;
		}
		frag.append(text.slice(pos));
		node.replaceWith(frag);
	}
}
