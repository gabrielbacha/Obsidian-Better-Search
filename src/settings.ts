// Plugin settings and their tab.
import { type App, PluginSettingTab, Setting } from 'obsidian';
import type BetterSearchPlugin from './main';
import { SEARCH_MODES, type SearchMode } from './engine/types';
import {
	ABOUT_AND_FEEDBACK,
	BUG_REPORT_URL,
	COMPANION_TOOLS,
	FEATURE_REQUEST_URL,
	GITHUB_REPO_URL,
	MORE_PLUGINS_URL,
	WEBSITE_URL,
} from './external-links';

export const MODE_LABELS: Record<SearchMode, string> = {
	smart: 'Smart',
	files: 'Files',
	content: 'Content',
	prefix: 'Word prefixes',
	exact: 'Exact',
	regex: 'Regex',
};

export const MODE_HINTS: Record<SearchMode, string> = {
	smart: 'Titles, content and word prefixes together, best first',
	files: 'File names, aliases and folders, VS Code quick-open matching',
	content: 'Note text, tolerant of typos and partial words',
	prefix: 'Each word starts a word, in order: "obs se al" finds "Obsidian search alternatives"',
	exact: 'The literal text, like find in files',
	regex: 'A JavaScript regular expression, line by line',
};

export interface BetterSearchSettings {
	defaultMode: SearchMode;
	resultLimit: number;
	linesPerNote: number;
	showPreview: boolean;
	panelPreview: boolean;
	recentQueries: string[];
	/** What Cmd/Ctrl+Shift+F opens. 'off' leaves Obsidian's own search on that key. */
	searchKey: 'off' | 'modal' | 'panel';
	/** The left sidebar tab is added once; after that the user's layout decides. */
	sidebarTabAdded: boolean;
	/** Show PDFs, images and other attachments in every search, not only with `ext:`. */
	attachmentsInAllSearches: boolean;
	/** Folders whose notes come after all other results, as the user typed them. */
	lowPriorityFolders: string[];
}

export const DEFAULT_SETTINGS: BetterSearchSettings = {
	defaultMode: 'smart',
	resultLimit: 60,
	linesPerNote: 3,
	showPreview: true,
	panelPreview: true,
	recentQueries: [],
	searchKey: 'off',
	sidebarTabAdded: false,
	attachmentsInAllSearches: false,
	lowPriorityFolders: [],
};

export class BetterSearchSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: BetterSearchPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const s = this.plugin.settings;
		const save = () => void this.plugin.saveSettings();

		new Setting(containerEl)
			.setName('Default mode')
			.setDesc('The mode a new search starts in. In the search box, the tab key or cmd/ctrl+1–6 switches it.')
			.addDropdown(d => {
				for (const m of SEARCH_MODES) d.addOption(m, MODE_LABELS[m]);
				d.setValue(s.defaultMode).onChange(v => {
					s.defaultMode = v as SearchMode;
					save();
				});
			});
		new Setting(containerEl)
			.setName('Cmd/Ctrl+Shift+F')
			.setDesc("Open Better Search with Obsidian's search-in-all-files key. Only in this vault; Obsidian's search keeps the key in vaults without this plugin.")
			.addDropdown(d => d
				.addOption('off', "Obsidian's search (unchanged)")
				.addOption('modal', 'Better Search pop-up')
				.addOption('panel', 'Better Search side panel')
				.setValue(s.searchKey)
				.onChange(v => {
					s.searchKey = v as BetterSearchSettings['searchKey'];
					save();
				}));
		new Setting(containerEl)
			.setName('Notes shown')
			.setDesc('Maximum number of notes in the result list.')
			.addSlider(sl => sl.setLimits(20, 200, 10).setValue(s.resultLimit).onChange(v => {
				s.resultLimit = v;
				save();
			}));
		new Setting(containerEl)
			.setName('Lines per note')
			.setDesc('Matching lines shown under each note before "more".')
			.addSlider(sl => sl.setLimits(1, 10, 1).setValue(s.linesPerNote).onChange(v => {
				s.linesPerNote = v;
				save();
			}));
		new Setting(containerEl)
			.setName('Preview in the pop-up')
			.setDesc('Show the selected note next to the results.')
			.addToggle(t => t.setValue(s.showPreview).onChange(v => {
				s.showPreview = v;
				save();
			}));
		new Setting(containerEl)
			.setName('Preview in the side panel')
			.setDesc('Show the selected note under the results in the side panel.')
			.addToggle(t => t.setValue(s.panelPreview).onChange(v => {
				s.panelPreview = v;
				save();
			}));
		new Setting(containerEl)
			.setName('Recent searches')
			.setDesc(`${s.recentQueries.length} saved. They appear when the search box is empty.`)
			.addButton(b => b.setButtonText('Clear').onClick(() => {
				s.recentQueries = [];
				save();
				this.display();
			}));
		new Setting(containerEl)
			.setName('Attachments in every search')
			.setDesc('Notes, canvases and bases are always searched. PDFs, images and other files are found by name, and by default only when the search names their type, for example ext:pdf or ext:png,jpg.')
			.addToggle(t => t.setValue(s.attachmentsInAllSearches).onChange(v => {
				s.attachmentsInAllSearches = v;
				save();
			}));
		new Setting(containerEl)
			.setName('Lower-priority folders')
			.setDesc('One folder per line. Results from these folders, and the folders inside them, come after all other results. A search with path: inside one of them ranks it normally.')
			.addTextArea(t => {
				t.setPlaceholder('Archive').setValue(s.lowPriorityFolders.join('\n')).onChange(v => {
					s.lowPriorityFolders = parseFolderList(v);
					save();
				});
				t.inputEl.rows = 4;
			});
		new Setting(containerEl).setName('Excluded files').setDesc('To leave files out of search completely, add them to Settings › Files and links › Excluded files. Better Search skips them.');

		new Setting(containerEl).setName(ABOUT_AND_FEEDBACK.heading).setHeading();
		new Setting(containerEl)
			.setName(ABOUT_AND_FEEDBACK.name)
			.setDesc(ABOUT_AND_FEEDBACK.description)
			.addButton(b => b.setButtonText(ABOUT_AND_FEEDBACK.websiteLabel).setCta().onClick(() => openExternalLink(WEBSITE_URL)))
			.addButton(b => b.setButtonText(ABOUT_AND_FEEDBACK.morePluginsLabel).onClick(() => openExternalLink(MORE_PLUGINS_URL)))
			.addButton(b => b.setButtonText(ABOUT_AND_FEEDBACK.featureRequestLabel).onClick(() => openExternalLink(FEATURE_REQUEST_URL)))
			.addButton(b => b.setButtonText(ABOUT_AND_FEEDBACK.bugReportLabel).onClick(() => openExternalLink(BUG_REPORT_URL)))
			.addButton(b => b.setButtonText(ABOUT_AND_FEEDBACK.starLabel).onClick(() => openExternalLink(GITHUB_REPO_URL)));

		new Setting(containerEl).setName('Also by Gabriel Bacha').setHeading();
		for (const tool of COMPANION_TOOLS) {
			new Setting(containerEl)
				.setName(tool.name)
				.setDesc(tool.description)
				.addButton(b => b.setButtonText(tool.label).onClick(() => openExternalLink(tool.url)));
		}
	}
}

/** One folder per line; surrounding spaces and slashes are dropped. */
export function parseFolderList(text: string): string[] {
	return text.split('\n').map(line => line.trim().replace(/^\/+|\/+$/gu, '')).filter(Boolean);
}

function openExternalLink(url: string): void {
	window.open(url, '_blank', 'noopener,noreferrer');
}
