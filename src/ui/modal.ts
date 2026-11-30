// The pop-up: results on the left, live preview on the right.
import { type App, Component, Modal, Platform } from 'obsidian';
import type BetterSearchPlugin from '../main';
import { SearchController, type SearchState } from './controller';

export class SearchModal extends Modal {
	private controller: SearchController | null = null;
	private component = new Component();

	constructor(app: App, private plugin: BetterSearchPlugin, private initial?: Partial<SearchState>) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('bsearch-modal');
		this.contentEl.empty();
		this.component.load();
		this.controller = new SearchController(this.app, this.plugin, this.contentEl, this.component, {
			layout: 'modal',
			preview: this.plugin.settings.showPreview && !Platform.isPhone,
			onDone: () => this.close(),
		}, this.initial);
		this.plugin.controllers.add(this.controller);
		this.controller.focus();
	}

	onClose(): void {
		if (this.controller) this.plugin.controllers.delete(this.controller);
		this.controller?.destroy();
		this.component.unload();
		this.contentEl.empty();
	}
}
