// Better Search: VS Code-quality search for Obsidian.
import { MarkdownView, Plugin } from 'obsidian';
import { VaultIndexer } from './index/vault-indexer';
import { BetterSearchSettingTab, type BetterSearchSettings, DEFAULT_SETTINGS } from './settings';
import type { SearchController } from './ui/controller';
import { SearchModal } from './ui/modal';
import { SearchView, VIEW_TYPE } from './ui/view';
import { SearchClient } from './worker/client';

export default class BetterSearchPlugin extends Plugin {
	settings: BetterSearchSettings = DEFAULT_SETTINGS;
	client!: SearchClient;
	indexer!: VaultIndexer;
	/** Open search UIs, refreshed while indexing progresses. */
	controllers = new Set<SearchController>();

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

		this.app.workspace.onLayoutReady(() => void this.indexer.start(this));
	}

	onunload(): void {
		this.client?.destroy();
	}

	openModal(query?: string, mode?: BetterSearchSettings['defaultMode']): void {
		new SearchModal(this.app, this, { ...(query ? { query } : {}), ...(mode ? { mode } : {}) }).open();
	}

	async openPanel(): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
		const leaf = existing ?? this.app.workspace.getRightLeaf(false);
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
