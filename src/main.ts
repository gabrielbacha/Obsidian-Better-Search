// Better Search: VS Code-quality search for Obsidian.
import { type EventRef, MarkdownView, Platform, Plugin } from 'obsidian';
import { FOCUS_CHANGE_EVENT } from './folder-toolkit';
import { VaultIndexer } from './index/vault-indexer';
import { BetterSearchSettingTab, type BetterSearchSettings, DEFAULT_SETTINGS } from './settings';
import type { SearchController, SearchSnapshot } from './ui/controller';
import { CompareModal, omnisearchApi } from './ui/compare';
import { SearchModal } from './ui/modal';
import { SearchView, VIEW_TYPE } from './ui/view';
import { SearchClient } from './worker/client';

/** How long the pop-up keeps its last search after closing. */
const LAST_SEARCH_MS = 60_000;

export default class BetterSearchPlugin extends Plugin {
	settings: BetterSearchSettings = DEFAULT_SETTINGS;
	client!: SearchClient;
	indexer!: VaultIndexer;
	/** Open search UIs, refreshed while indexing progresses. */
	controllers = new Set<SearchController>();
	/** The pop-up's last search, in memory only. */
	private lastSearch: { snapshot: SearchSnapshot; closedAt: number } | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.client = new SearchClient();
		this.indexer = new VaultIndexer(this.app, this.client);
		let lastRefresh = 0;
		const refresh = () => {
			const now = Date.now();
			if (this.indexer.ready || now - lastRefresh > 400) {
				lastRefresh = now;
				for (const c of this.controllers) c.refresh();
			}
		};
		this.client.onIndexed = refresh;
		this.indexer.onProgress = refresh;

		this.registerView(VIEW_TYPE, leaf => new SearchView(leaf, this));
		this.addSettingTab(new BetterSearchSettingTab(this.app, this));
		this.addRibbonIcon('text-search', 'Better Search', () => this.openModal());

		this.addCommand({ id: 'open', name: 'Open search', callback: () => this.openModal() });
		this.addCommand({ id: 'open-panel', name: 'Open search in the side panel', callback: () => void this.openPanel() });
		this.addCommand({ id: 'search-selection', name: 'Search for the selected text', callback: () => this.openModal(this.selection()) });
		this.addCommand({ id: 'search-files', name: 'Search file names', callback: () => this.openModal(undefined, 'files') });
		this.addCommand({ id: 'search-content', name: 'Search note content', callback: () => this.openModal(undefined, 'content') });
		this.addCommand({
			id: 'compare-omnisearch',
			name: 'Compare with Omnisearch',
			checkCallback: checking => {
				const api = omnisearchApi();
				if (!api) return false;
				if (!checking) new CompareModal(this.app, this, api).open();
				return true;
			},
		});

		// Cmd/Ctrl+Shift+F, when the setting asks for it. A capture listener on
		// the window sees the key before Obsidian's hotkeys, so this wins over
		// core search in this vault without touching hotkeys.json, which every
		// vault shares.
		const onKey = (e: KeyboardEvent) => {
			if (this.settings.searchKey === 'off' || e.code !== 'KeyF' || !e.shiftKey || e.altKey) return;
			if (!(Platform.isMacOS ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			if (this.settings.searchKey === 'panel') void this.openPanel();
			else this.openModal(this.selection() || undefined);
		};
		this.registerDomEvent(window, 'keydown', onKey, { capture: true });
		this.registerEvent(this.app.workspace.on('window-open', w => this.registerDomEvent(w.win, 'keydown', onKey, { capture: true })));

		// Follow Folder Toolkit's focused folder while a search is open.
		this.registerEvent((this.app.workspace as unknown as { on(name: string, callback: () => void): EventRef }).on(FOCUS_CHANGE_EVENT, () => {
			for (const c of this.controllers) c.refresh();
		}));

		this.app.workspace.onLayoutReady(() => {
			void this.indexer.start(this);
			void this.addSidebarTab();
		});
	}

	onunload(): void {
		this.client?.destroy();
	}

	openModal(query?: string, mode?: BetterSearchSettings['defaultMode']): void {
		// A plain open within a minute of closing comes back to the same search.
		const restore = !query && !mode && this.lastSearch && Date.now() - this.lastSearch.closedAt < LAST_SEARCH_MS ? this.lastSearch.snapshot : undefined;
		new SearchModal(this.app, this, { ...(query ? { query } : {}), ...(mode ? { mode } : {}) }, restore).open();
	}

	/** Keep the pop-up's search for a minute after it closes. A cleared search box is not kept. */
	rememberSearch(snapshot: SearchSnapshot): void {
		this.lastSearch = snapshot.state.query.trim() ? { snapshot, closedAt: Date.now() } : null;
	}

	/** Put a tab next to Files, Search and Bookmarks once, without switching to it. */
	private async addSidebarTab(): Promise<void> {
		if (this.settings.sidebarTabAdded) return;
		if (!this.app.workspace.getLeavesOfType(VIEW_TYPE).length) {
			await this.app.workspace.getLeftLeaf(false)?.setViewState({ type: VIEW_TYPE, active: false });
		}
		this.settings.sidebarTabAdded = true;
		await this.saveSettings();
	}

	async openPanel(): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
		const leaf = existing ?? this.app.workspace.getLeftLeaf(false);
		if (!leaf) return;
		if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
		await this.app.workspace.revealLeaf(leaf);
		if (leaf.view instanceof SearchView) leaf.view.focusSearch(this.selection() || undefined);
	}

	private selection(): string {
		return this.app.workspace.getActiveViewOfType(MarkdownView)?.editor.getSelection().trim() ?? '';
	}

	async loadSettings(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<BetterSearchSettings> | null) };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
