// The search UI shared by the pop-up and the side panel: search box with
// toggles, mode chips, grouped results, preview and keyboard handling.
import { type App, type Component, Platform, setIcon, setTooltip, TFile } from 'obsidian';
import { extensionOf, SEARCH_MODES, type LineMatch, type NoteResult, type Range, type SearchMode, type SearchResponse } from '../engine/types';
import type BetterSearchPlugin from '../main';
import { folderToolkitStatus } from '../folder-toolkit';
import { MODE_HINTS, MODE_LABELS } from '../settings';
import { FolderToolkitInfoModal } from './folder-toolkit-modal';
import { insertLink, openFileIn, openResult, type OpenTarget } from './open';
import { Preview } from './preview';

/** Lines fetched per note; the setting decides how many show before "more". */
const LINES_FETCHED = 12;
const MOD = Platform.isMacOS ? '⌘' : 'Ctrl+';

export interface SearchState {
	query: string;
	mode: SearchMode;
	matchCase: boolean;
	wholeWord: boolean;
	currentFolder: boolean;
	/** Only the folder focused in Folder Toolkit. */
	focusedFolder: boolean;
}

/** What the pop-up remembers when it closes, to come back to the same search. */
export interface SearchSnapshot {
	state: SearchState;
	/** `path#line` of the selected result; line -1 is the note itself. */
	selectedKey: string;
	expanded: string[];
	scrollTop: number;
}

export interface ControllerHost {
	layout: 'modal' | 'panel';
	preview: boolean;
	/** Called after a result was opened or a link inserted. */
	onDone?: () => void;
	/** Called when the state changes, for the panel to persist it. */
	onState?: (state: SearchState) => void;
}

type ToggleKey = 'matchCase' | 'wholeWord' | 'currentFolder' | 'focusedFolder';
const FOCUSED_FOLDER_LABEL = 'Only the folder focused in Folder Toolkit';

type Item =
	| { kind: 'note'; result: NoteResult; el: HTMLElement }
	| { kind: 'line'; result: NoteResult; line: LineMatch; el: HTMLElement }
	| { kind: 'recent-query'; query: string; el: HTMLElement }
	| { kind: 'recent-file'; path: string; el: HTMLElement };

export class SearchController {
	readonly el: HTMLElement;
	readonly inputEl: HTMLInputElement;
	state: SearchState;
	private chips = new Map<SearchMode, HTMLElement>();
	private toggles: Record<ToggleKey, HTMLElement>;
	private statsEl: HTMLElement;
	private listEl: HTMLElement;
	private preview: Preview | null = null;
	private items: Item[] = [];
	private selected = -1;
	private expanded = new Set<string>();
	private last: SearchResponse | null = null;
	private lastSearchKey = '';
	private timer = 0;
	/** Selection and scroll to put back once the restored search has results. */
	private pendingRestore: { selectedKey: string; scrollTop: number } | null = null;

	constructor(private app: App, private plugin: BetterSearchPlugin, parent: HTMLElement, private owner: Component, private host: ControllerHost, initial?: Partial<SearchState>, restore?: SearchSnapshot) {
		this.state = { query: '', mode: plugin.settings.defaultMode, matchCase: false, wholeWord: false, currentFolder: false, focusedFolder: false, ...(restore?.state ?? initial) };
		if (restore) {
			this.expanded = new Set(restore.expanded);
			this.pendingRestore = { selectedKey: restore.selectedKey, scrollTop: restore.scrollTop };
		}
		this.el = parent.createDiv({ cls: `bsearch bsearch-${host.layout}` });

		const bar = this.el.createDiv({ cls: 'bsearch-bar' });
		setIcon(bar.createDiv({ cls: 'bsearch-bar-icon' }), 'search');
		this.inputEl = bar.createEl('input', { cls: 'bsearch-input', attr: { type: 'text', spellcheck: 'false', placeholder: 'Search notes…', 'aria-label': 'Search' } });
		this.inputEl.value = this.state.query;
		// The side panel is narrow, so its toggles get their own row under the search box.
		const toggleBox = (host.layout === 'panel' ? this.el : bar).createDiv({ cls: 'bsearch-toggles' });
		this.toggles = {
			matchCase: this.toggle(toggleBox, 'case-sensitive', `Match case (${Platform.isMacOS ? '⌥' : 'Alt+'}C)`, 'matchCase'),
			wholeWord: this.toggle(toggleBox, 'whole-word', `Whole word, no fuzzy matching (${Platform.isMacOS ? '⌥' : 'Alt+'}W)`, 'wholeWord'),
			currentFolder: this.toggle(toggleBox, 'folder-search', 'Only the folder of the active note', 'currentFolder'),
			focusedFolder: this.toggle(toggleBox, 'focus', FOCUSED_FOLDER_LABEL, 'focusedFolder', 'Focused folder only'),
		};
		const info = toggleBox.createEl('button', { cls: 'bsearch-info clickable-icon', attr: { type: 'button', 'aria-label': 'About the focused-folder search (works with Folder Toolkit)' } });
		setIcon(info, 'info');
		setTooltip(info, 'About the focused-folder search (works with Folder Toolkit)');
		info.addEventListener('mousedown', e => e.preventDefault());
		info.addEventListener('click', () => new FolderToolkitInfoModal(this.app).open());

		const modes = this.el.createDiv({ cls: 'bsearch-modes', attr: { role: 'tablist' } });
		SEARCH_MODES.forEach((mode, i) => {
			const chip = modes.createEl('button', { cls: 'bsearch-chip', attr: { role: 'tab', type: 'button' } });
			chip.createSpan({ cls: 'bsearch-chip-label', text: MODE_LABELS[mode] });
			// The pop-up shows each mode's shortcut; the narrow side panel keeps it in the tooltip.
			if (host.layout === 'modal') chip.createEl('kbd', { cls: 'bsearch-chip-key', text: `${MOD}${i + 1}`, attr: { 'aria-hidden': 'true' } });
			setTooltip(chip, `${MODE_HINTS[mode]} (${MOD}${i + 1})`);
			chip.addEventListener('click', () => this.setMode(mode));
			this.chips.set(mode, chip);
		});
		this.statsEl = modes.createDiv({ cls: 'bsearch-stats' });

		const body = this.el.createDiv({ cls: 'bsearch-body' });
		this.listEl = body.createDiv({ cls: 'bsearch-results', attr: { role: 'listbox' } });
		if (host.preview) this.preview = new Preview(app, body, owner);
		if (host.layout === 'modal') this.footer();

		this.inputEl.addEventListener('input', () => {
			this.state.query = this.inputEl.value;
			this.expanded.clear();
			this.schedule();
		});
		this.inputEl.addEventListener('keydown', e => this.keydown(e));
		this.refreshChrome();
		void this.run();
	}

	focus(): void {
		this.inputEl.focus();
		this.inputEl.select();
	}

	setQuery(query: string): void {
		this.inputEl.value = query;
		this.state.query = query;
		void this.run();
	}

	setMode(mode: SearchMode): void {
		this.state.mode = mode;
		this.refreshChrome();
		void this.run();
		this.inputEl.focus();
	}

	/** Re-run the current query, for example after indexing progressed. */
	refresh(): void {
		void this.run();
	}

	/** The current search, selection and scroll position. */
	snapshot(): SearchSnapshot {
		const item = this.items[this.selected];
		return { state: { ...this.state }, selectedKey: item ? itemKey(item) : '', expanded: [...this.expanded], scrollTop: this.listEl.scrollTop };
	}

	destroy(): void {
		window.clearTimeout(this.timer);
		this.preview?.destroy();
	}

	// ── Searching ───────────────────────────────────────────────────────────

	private schedule(): void {
		window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => void this.run(), 0);
	}

	private async run(): Promise<void> {
		this.host.onState?.({ ...this.state });
		const query = this.state.query.trim();
		if (!query) {
			this.last = null;
			this.lastSearchKey = '';
			this.renderEmpty();
			return;
		}
		const focused = this.state.focusedFolder ? folderToolkitStatus(this.app).focused : null;
		const folder = this.state.focusedFolder
			? (focused ?? '')
			: this.state.currentFolder ? (this.app.workspace.getActiveFile()?.parent?.path ?? '') : '';
		this.refreshFocusedTooltip(focused);
		const response = await this.plugin.client.search(query, {
			mode: this.state.mode,
			matchCase: this.state.matchCase,
			wholeWord: this.state.wholeWord,
			folder: folder === '/' ? '' : folder,
			limit: this.plugin.settings.resultLimit,
			linesPerNote: LINES_FETCHED,
			attachments: this.plugin.settings.attachmentsInAllSearches,
			lowPriority: this.plugin.settings.lowPriorityFolders.map(f => f.toLowerCase()),
		});
		// null: a newer query replaced this one; keep the current list on screen.
		if (!response || query !== this.state.query.trim()) return;
		this.last = response;
		// A new query or mode starts at the best match; a refresh of the same search keeps the selection.
		const key = `${this.state.mode}\u0000${query}\u0000${this.state.matchCase}\u0000${this.state.wholeWord}\u0000${folder}`;
		const keepSelection = key === this.lastSearchKey;
		this.lastSearchKey = key;
		this.renderResults(response, keepSelection);
	}

	/** The focused-folder toggle names the folder it searches, or says that none is focused. */
	private refreshFocusedTooltip(focused: string | null): void {
		const label = !this.state.focusedFolder ? FOCUSED_FOLDER_LABEL
			: focused ? `${FOCUSED_FOLDER_LABEL}: ${focused}`
			: `${FOCUSED_FOLDER_LABEL}: no folder is focused, so the whole vault is searched`;
		this.toggles.focusedFolder.setAttr('aria-label', label);
		setTooltip(this.toggles.focusedFolder, label);
	}

	// ── Rendering ───────────────────────────────────────────────────────────

	private refreshChrome(): void {
		for (const [mode, chip] of this.chips) {
			chip.toggleClass('is-active', mode === this.state.mode);
			chip.setAttr('aria-selected', String(mode === this.state.mode));
		}
		for (const key of ['matchCase', 'wholeWord', 'currentFolder', 'focusedFolder'] as const) {
			this.toggles[key].toggleClass('is-active', this.state[key]);
			this.toggles[key].setAttr('aria-pressed', String(this.state[key]));
		}
		this.inputEl.placeholder = this.state.mode === 'regex' ? 'Regular expression…' : `Search ${MODE_LABELS[this.state.mode].toLowerCase()}…`;
	}

	/** `text`, when given, shows next to the icon, for a toggle whose icon alone does not say what it does. */
	private toggle(parent: HTMLElement, icon: string, label: string, key: ToggleKey, text?: string): HTMLElement {
		const el = parent.createEl('button', { cls: 'bsearch-toggle clickable-icon', attr: { type: 'button', 'aria-label': label } });
		setIcon(el, icon);
		if (text) {
			el.addClass('bsearch-toggle-labeled');
			el.createSpan({ cls: 'bsearch-toggle-text', text });
		}
		setTooltip(el, label);
		el.addEventListener('click', () => this.flip(key));
		return el;
	}

	private flip(key: ToggleKey): void {
		// Without a Folder Toolkit that shares its focus, the button explains what it needs instead of turning on.
		if (key === 'focusedFolder' && !this.state.focusedFolder && folderToolkitStatus(this.app).state !== 'ready') {
			new FolderToolkitInfoModal(this.app).open();
			return;
		}
		this.state[key] = !this.state[key];
		// The two folder scopes exclude each other.
		if (key === 'focusedFolder' && this.state.focusedFolder) this.state.currentFolder = false;
		if (key === 'currentFolder' && this.state.currentFolder) this.state.focusedFolder = false;
		this.refreshChrome();
		void this.run();
		this.inputEl.focus();
	}

	private status(): string {
		const { indexer } = this.plugin;
		if (!indexer.ready) return `Indexing ${this.plugin.client.indexed} of ${indexer.total} notes…`;
		return '';
	}

	private renderEmpty(): void {
		this.listEl.empty();
		this.items = [];
		this.statsEl.setText(this.status());
		const recent = this.plugin.settings.recentQueries;
		if (recent.length) {
			this.listEl.createDiv({ cls: 'bsearch-section', text: 'Recent searches' });
			for (const query of recent.slice(0, 8)) {
				const el = this.listEl.createDiv({ cls: 'bsearch-item bsearch-recent' });
				setIcon(el.createSpan({ cls: 'bsearch-recent-icon' }), 'history');
				el.createSpan({ text: query });
				this.addItem({ kind: 'recent-query', query, el });
			}
		}
		const files = this.app.workspace.getLastOpenFiles().filter(p => this.app.vault.getAbstractFileByPath(p) instanceof TFile).slice(0, 8);
		if (files.length) {
			this.listEl.createDiv({ cls: 'bsearch-section', text: 'Recent notes' });
			for (const path of files) {
				const el = this.listEl.createDiv({ cls: 'bsearch-item bsearch-recent' });
				setIcon(el.createSpan({ cls: 'bsearch-recent-icon' }), fileIcon(path));
				el.createSpan({ text: path.replace(/\.md$/u, '').split('/').pop() ?? path });
				el.createSpan({ cls: 'bsearch-path', text: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '' });
				this.addItem({ kind: 'recent-file', path, el });
			}
		}
		if (!recent.length && !files.length) this.listEl.createDiv({ cls: 'bsearch-empty', text: 'Type to search. Tab switches the mode.' });
		this.select(this.items.length ? 0 : -1);
		this.preview?.clear();
	}

	private renderResults(response: SearchResponse, keepSelection = true): void {
		const keep = keepSelection ? this.items[this.selected] : undefined;
		const restore = this.pendingRestore;
		this.pendingRestore = null;
		const keepKey = restore ? restore.selectedKey : keep ? itemKey(keep) : '';
		this.listEl.empty();
		this.items = [];
		const status = this.status();
		// "notes" while every result is a note; with canvases, bases or attachments in the list, "files".
		const noun = response.results.every(r => r.path.endsWith('.md')) ? 'note' : 'file';
		const count = response.total === 1 ? `1 ${noun}` : `${response.total} ${noun}s`;
		const scope = this.state.focusedFolder && !folderToolkitStatus(this.app).focused ? ' · no folder focused, whole vault' : '';
		this.statsEl.setText(status || `${count} · ${response.ms} ms${scope}`);
		if (response.error) {
			this.listEl.createDiv({ cls: 'bsearch-empty bsearch-error', text: response.error });
			this.preview?.clear();
			return;
		}
		if (!response.results.length) {
			this.listEl.createDiv({ cls: 'bsearch-empty', text: this.state.mode === 'smart' ? 'No matches.' : `No matches in ${MODE_LABELS[this.state.mode]} mode. Tab tries the next mode.` });
			this.preview?.clear('No results.');
			return;
		}
		const shown = this.plugin.settings.linesPerNote;
		for (const result of response.results) {
			const group = this.listEl.createDiv({ cls: 'bsearch-note' });
			const head = group.createDiv({ cls: 'bsearch-item bsearch-note-head', attr: { role: 'option' } });
			const titleRow = head.createDiv({ cls: 'bsearch-title-row' });
			setIcon(titleRow.createSpan({ cls: 'bsearch-file-icon' }), fileIcon(result.path));
			highlighted(titleRow.createSpan({ cls: 'bsearch-title' }), result.title, result.titleRanges);
			if (result.alias) {
				const alias = titleRow.createSpan({ cls: 'bsearch-alias' });
				alias.createSpan({ text: '→ ' });
				highlighted(alias.createSpan(), result.alias.text, result.alias.ranges);
			}
			if (result.matchCount) titleRow.createSpan({ cls: 'bsearch-count', text: String(result.matchCount) });
			if (result.folder) head.createDiv({ cls: 'bsearch-path', text: result.folder });
			this.addItem({ kind: 'note', result, el: head });

			const visible = this.expanded.has(result.path) ? result.lines : result.lines.slice(0, shown);
			for (const line of visible) {
				const el = group.createDiv({ cls: 'bsearch-item bsearch-line', attr: { role: 'option' } });
				if (line.headings.length) el.createDiv({ cls: 'bsearch-crumbs', text: line.headings.slice(-2).join(' › ') });
				highlighted(el.createDiv({ cls: 'bsearch-line-text' }), line.text, line.ranges);
				this.addItem({ kind: 'line', result, line, el });
			}
			const hidden = Math.max(result.lines.length, result.matchCount) - visible.length;
			if (hidden > 0) {
				const more = group.createDiv({ cls: 'bsearch-more', text: this.expanded.has(result.path) || result.lines.length <= shown ? `${hidden} more in the note` : `Show ${Math.min(hidden, result.lines.length - visible.length)} more` });
				more.addEventListener('click', () => {
					if (result.lines.length > visible.length) {
						this.expanded.add(result.path);
						this.renderResults(response);
					} else void this.openItem({ kind: 'note', result, el: head }, false);
				});
			}
		}
		const again = keepKey ? this.items.findIndex(i => itemKey(i) === keepKey) : -1;
		if (restore) {
			this.listEl.scrollTop = restore.scrollTop;
			this.select(again >= 0 ? again : 0, again < 0);
		} else this.select(again >= 0 ? again : 0);
	}

	/**
	 * Recent searches and notes act on click. A result is only selected and
	 * previewed on a plain click; it opens on double-click, its open button,
	 * Enter, Ctrl/Cmd+click or middle-click (new tab), or Shift+click (split).
	 */
	private addItem(item: Item): void {
		const index = this.items.length;
		this.items.push(item);
		// Keep focus in the search box so the keyboard keeps working after a click.
		item.el.addEventListener('mousedown', e => e.preventDefault());
		// Middle-click and Cmd/Ctrl+click open a background tab, like a browser:
		// the search stays open so several results can be opened in a row.
		item.el.addEventListener('auxclick', e => {
			if (e.button !== 1) return;
			e.preventDefault();
			if ('result' in item) this.select(index, false);
			void this.openItem(item, 'tab', true);
		});
		if (!('result' in item)) {
			item.el.addEventListener('click', e => {
				const target = targetFor(e);
				void this.openItem(item, target, target === 'tab');
			});
			return;
		}
		const open = item.el.createEl('button', { cls: 'bsearch-open clickable-icon', attr: { type: 'button', 'aria-label': 'Open note' } });
		setIcon(open, 'arrow-up-right');
		open.addEventListener('click', e => {
			e.stopPropagation();
			const target = targetFor(e);
			void this.openItem(item, target, target === 'tab');
		});
		item.el.addEventListener('click', e => {
			const target = targetFor(e);
			if (target === 'tab') this.select(index, false);
			if (target) void this.openItem(item, target, target === 'tab');
			else this.select(index, false);
		});
		item.el.addEventListener('dblclick', e => {
			// Each click of a Cmd/Ctrl double-click already opened a background tab.
			const target = targetFor(e);
			if (target !== 'tab') void this.openItem(item, target);
		});
	}

	private select(index: number, scroll = true): void {
		this.items[this.selected]?.el.removeClass('is-selected');
		this.selected = index;
		const item = this.items[index];
		if (!item) return;
		item.el.addClass('is-selected');
		if (scroll) item.el.scrollIntoView({ block: 'nearest' });
		if (this.preview && 'result' in item) this.preview.show(item.result, item.kind === 'line' ? item.line : item.result.lines[0], previewWords(item.result));
	}

	private footer(): void {
		const f = this.el.createDiv({ cls: 'bsearch-footer' });
		const hint = (keys: string, what: string) => {
			const h = f.createSpan({ cls: 'bsearch-hint' });
			h.createEl('kbd', { text: keys });
			h.createSpan({ text: what });
		};
		hint('↑↓', 'move');
		hint(`${MOD}↑↓`, 'jump note');
		hint('↵', 'open');
		hint('Click', 'preview');
		hint('Double-click', 'open');
		hint(`${MOD}↵ ${MOD}Click`, 'background tab');
		hint('⇧↵', 'split');
		hint(Platform.isMacOS ? '⌥↵' : 'Alt+↵', 'insert link');
		hint('Tab', 'mode');
	}

	// ── Keyboard and opening ────────────────────────────────────────────────

	private keydown(e: KeyboardEvent): void {
		const mod = Platform.isMacOS ? e.metaKey : e.ctrlKey;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const dir = e.key === 'ArrowDown' ? 1 : -1;
			if (mod) this.jumpNote(dir);
			else this.select(clamp(this.selected + dir, 0, this.items.length - 1));
		} else if (e.key === 'Enter') {
			e.preventDefault();
			const item = this.items[this.selected];
			if (!item) return;
			if (e.altKey && 'result' in item) {
				if (insertLink(this.app, item.result.path)) this.done();
				return;
			}
			// Cmd/Ctrl+Enter opens a background tab and keeps the search open, like Cmd/Ctrl+click.
			void this.openItem(item, mod ? 'tab' : e.shiftKey ? 'split' : false, mod);
		} else if (e.key === 'Tab') {
			e.preventDefault();
			const i = SEARCH_MODES.indexOf(this.state.mode);
			this.setMode(SEARCH_MODES[(i + (e.shiftKey ? -1 : 1) + SEARCH_MODES.length) % SEARCH_MODES.length] ?? 'smart');
		} else if (mod && /^Digit[1-6]$/u.test(e.code)) {
			e.preventDefault();
			this.setMode(SEARCH_MODES[Number(e.code.slice(5)) - 1] ?? 'smart');
		} else if (e.altKey && !mod && (e.code === 'KeyC' || e.code === 'KeyW')) {
			e.preventDefault();
			this.flip(e.code === 'KeyC' ? 'matchCase' : 'wholeWord');
		}
	}

	private jumpNote(dir: number): void {
		for (let i = this.selected + dir; i >= 0 && i < this.items.length; i += dir) {
			if (this.items[i]?.kind === 'note') return this.select(i);
		}
	}

	/** `background` opens without focusing the note and keeps the search open. */
	private async openItem(item: Item, target: OpenTarget, background = false): Promise<void> {
		if (item.kind === 'recent-query') {
			this.setQuery(item.query);
			return;
		}
		if (item.kind === 'recent-file') {
			const file = this.app.vault.getAbstractFileByPath(item.path);
			if (file instanceof TFile) await openFileIn(this.app, file, target, !background);
			if (background) this.inputEl.focus();
			else this.done();
			return;
		}
		this.remember();
		await openResult(this.app, item.result.path, item.kind === 'line' ? item.line : item.result.lines[0], target, !background);
		if (background) this.inputEl.focus();
		else this.done();
	}

	private remember(): void {
		const q = this.state.query.trim();
		if (!q) return;
		const list = this.plugin.settings.recentQueries.filter(x => x !== q);
		list.unshift(q);
		this.plugin.settings.recentQueries = list.slice(0, 15);
		void this.plugin.saveSettings();
	}

	private done(): void {
		this.host.onDone?.();
	}
}

function highlighted(el: HTMLElement, text: string, ranges: Range[]): void {
	let pos = 0;
	for (const [s, e] of ranges) {
		if (s < pos) continue;
		if (s > pos) el.appendText(text.slice(pos, s));
		el.createSpan({ cls: 'bsearch-hl', text: text.slice(s, e) });
		pos = e;
	}
	if (pos < text.length) el.appendText(text.slice(pos));
}

/** Highlighted words of a result, to mark them in the preview. */
function previewWords(result: NoteResult): string[] {
	const out: string[] = [];
	for (const line of result.lines) for (const [s, e] of line.ranges) out.push(line.text.slice(s, e));
	return out;
}

/** `path#line` of a result row, line -1 for the note itself; empty for recent items. */
function itemKey(item: Item): string {
	return 'result' in item ? `${item.result.path}#${item.kind === 'line' ? item.line.line : -1}` : '';
}

function targetFor(e: MouseEvent): OpenTarget {
	if (Platform.isMacOS ? e.metaKey : e.ctrlKey) return 'tab';
	return e.shiftKey ? 'split' : false;
}

function clamp(v: number, lo: number, hi: number): number {
	return Math.max(lo, Math.min(hi, v));
}

const IMAGE = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif']);
const AUDIO = new Set(['mp3', 'wav', 'm4a', 'ogg', 'flac', 'webm', '3gp']);
const VIDEO = new Set(['mp4', 'mov', 'mkv', 'ogv']);

/** Lucide icon for a file, by its extension. */
function fileIcon(path: string): string {
	const ext = extensionOf(path);
	if (ext === 'md') return 'file-text';
	if (ext === 'canvas') return 'layout-dashboard';
	if (ext === 'base') return 'table';
	if (IMAGE.has(ext)) return 'image';
	if (AUDIO.has(ext)) return 'file-audio';
	if (VIDEO.has(ext)) return 'file-video';
	return 'file';
}
