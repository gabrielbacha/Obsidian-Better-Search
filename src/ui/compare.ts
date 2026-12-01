// Side-by-side comparison with Omnisearch, through Omnisearch's public API.
// Each list shows where its notes rank in the other list, so differences
// in ranking are visible at a glance.
import { type App, Modal, TFile, setIcon } from 'obsidian';
import type BetterSearchPlugin from '../main';

interface OmnisearchResult {
	path: string;
	basename: string;
}

interface OmnisearchApi {
	search(query: string): Promise<OmnisearchResult[]>;
}

export function omnisearchApi(): OmnisearchApi | undefined {
	return (globalThis as { omnisearch?: OmnisearchApi }).omnisearch;
}

interface Row {
	path: string;
	title: string;
	folder: string;
}

const SHOWN = 15;

export class CompareModal extends Modal {
	private inputEl!: HTMLInputElement;
	private columns!: { bs: HTMLElement; omni: HTMLElement };
	private timer = 0;
	private token = 0;

	constructor(app: App, private plugin: BetterSearchPlugin, private api: OmnisearchApi) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('bsearch-compare-modal');
		const { contentEl } = this;
		contentEl.empty();
		const bar = contentEl.createDiv({ cls: 'bsearch-bar' });
		setIcon(bar.createSpan({ cls: 'bsearch-bar-icon' }), 'text-search');
		this.inputEl = bar.createEl('input', { cls: 'bsearch-input', attr: { type: 'text', placeholder: 'Type a search to compare Better Search (Smart) with Omnisearch' } });
		this.inputEl.addEventListener('input', () => {
			window.clearTimeout(this.timer);
			this.timer = window.setTimeout(() => void this.run(), 120);
		});
		const body = contentEl.createDiv({ cls: 'bsearch-compare' });
		this.columns = { bs: body.createDiv({ cls: 'bsearch-compare-col' }), omni: body.createDiv({ cls: 'bsearch-compare-col' }) };
		this.header(this.columns.bs, 'Better Search', '');
		this.header(this.columns.omni, 'Omnisearch', '');
		contentEl.createDiv({ cls: 'bsearch-compare-hint', text: 'The badge shows where the note ranks in the other list. Double-click a note to open it.' });
		this.inputEl.focus();
	}

	onClose(): void {
		window.clearTimeout(this.timer);
		this.contentEl.empty();
	}

	private header(col: HTMLElement, name: string, stats: string): void {
		col.empty();
		const head = col.createDiv({ cls: 'bsearch-compare-head' });
		head.createSpan({ cls: 'bsearch-compare-name', text: name });
		head.createSpan({ cls: 'bsearch-stats', text: stats });
	}

	private async run(): Promise<void> {
		const query = this.inputEl.value.trim();
		const token = ++this.token;
		if (!query) {
			this.header(this.columns.bs, 'Better Search', '');
			this.header(this.columns.omni, 'Omnisearch', '');
			return;
		}
		let t0 = performance.now();
		const mine = await this.plugin.client.search(query, { mode: 'smart', limit: 100, linesPerNote: 1 });
		const bsMs = performance.now() - t0;
		t0 = performance.now();
		let theirs: OmnisearchResult[] = [];
		let omniError = '';
		try {
			theirs = await this.api.search(query);
		} catch (error) {
			omniError = error instanceof Error ? error.message : String(error);
		}
		const omniMs = performance.now() - t0;
		if (token !== this.token || !mine) return;

		const bsRows: Row[] = mine.results.map(r => ({ path: r.path, title: r.title, folder: r.folder }));
		const omniRows: Row[] = theirs.map(r => ({ path: r.path, title: r.basename, folder: r.path.includes('/') ? r.path.slice(0, r.path.lastIndexOf('/')) : '' }));
		this.fill(this.columns.bs, 'Better Search', `${mine.total} notes · ${bsMs.toFixed(0)} ms`, bsRows, omniRows, 'Omnisearch');
		this.fill(this.columns.omni, 'Omnisearch', omniError || `${theirs.length} notes · ${omniMs.toFixed(0)} ms`, omniRows, bsRows, 'Better Search');
	}

	private fill(col: HTMLElement, name: string, stats: string, rows: Row[], other: Row[], otherName: string): void {
		this.header(col, name, stats);
		if (!rows.length) {
			col.createDiv({ cls: 'bsearch-empty', text: 'No matches.' });
			return;
		}
		const otherRank = new Map(other.map((r, i) => [r.path, i + 1]));
		rows.slice(0, SHOWN).forEach((row, i) => {
			const el = col.createDiv({ cls: 'bsearch-item bsearch-compare-row' });
			el.createSpan({ cls: 'bsearch-compare-rank', text: String(i + 1) });
			const text = el.createDiv({ cls: 'bsearch-compare-text' });
			text.createDiv({ cls: 'bsearch-title', text: row.title });
			if (row.folder) text.createDiv({ cls: 'bsearch-path', text: row.folder });
			const rank = otherRank.get(row.path);
			const badge = el.createSpan({ cls: 'bsearch-compare-badge', text: rank ? `#${rank}` : '–' });
			badge.setAttr('aria-label', rank ? `${otherName} ranks it #${rank}` : `Not in ${otherName}'s results`);
			badge.toggleClass('is-missing', !rank);
			badge.toggleClass('is-lower', rank !== undefined && rank > i + 1 + 2);
			el.addEventListener('dblclick', () => {
				const file = this.app.vault.getAbstractFileByPath(row.path);
				if (file instanceof TFile) void this.app.workspace.getLeaf(false).openFile(file);
				this.close();
			});
		});
	}
}
