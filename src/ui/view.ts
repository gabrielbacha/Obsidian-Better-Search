// The side panel: the same search UI, kept open, with its state saved.
import { ItemView, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import type BetterSearchPlugin from '../main';
import { SearchController, type SearchState } from './controller';

export const VIEW_TYPE = 'better-search-view';

export class SearchView extends ItemView {
	private controller: SearchController | null = null;
	private saved: Partial<SearchState> = {};

	constructor(leaf: WorkspaceLeaf, private plugin: BetterSearchPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'Better Search';
	}

	getIcon(): string {
		return 'text-search';
	}

	async onOpen(): Promise<void> {
		this.build();
	}

	async onClose(): Promise<void> {
		this.teardown();
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), search: this.controller?.state ?? this.saved };
	}

	async setState(state: { search?: Partial<SearchState> }, result: ViewStateResult): Promise<void> {
		if (state.search) {
			this.saved = state.search;
			this.build();
		}
		await super.setState(state, result);
	}

	focusSearch(query?: string): void {
		if (query !== undefined) this.controller?.setQuery(query);
		this.controller?.focus();
	}

	private build(): void {
		this.teardown();
		this.contentEl.empty();
		this.contentEl.addClass('bsearch-view');
		this.controller = new SearchController(this.app, this.plugin, this.contentEl, this, {
			layout: 'panel',
			preview: this.plugin.settings.panelPreview,
			onState: s => {
				this.saved = s;
				this.app.workspace.requestSaveLayout();
			},
		}, this.saved);
		this.plugin.controllers.add(this.controller);
	}

	private teardown(): void {
		if (this.controller) {
			this.plugin.controllers.delete(this.controller);
			this.controller.destroy();
		}
		this.controller = null;
	}
}
