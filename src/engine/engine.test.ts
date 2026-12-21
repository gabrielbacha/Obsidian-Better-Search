import { describe, expect, it } from 'vitest';
import { canvasText } from './canvas-text';
import { SearchEngine } from './engine';
import { scoreFuzzy, scoreItem } from './fuzzy-scorer';
import { parseQuery } from './query';
import { editDistance, isSubsequence } from './terms';
import { displayLine, fold } from './text';
import type { NoteInput, SearchMode } from './types';

const NOTES: NoteInput[] = [
	{ path: 'Research/Obsidian search alternatives research.md', title: 'Obsidian search alternatives research', text: '# Options\n\nOmnisearch uses MiniSearch.\n\nVS Code uses ripgrep for find in files.', mtime: 3 },
	{ path: 'Books/Never split the difference.md', title: 'Never split the difference', text: '---\naliases: [NSTD]\n---\n# Negotiation\n\nUse **tactical empathy** to label emotions.\n\nAn accusation audit lists the worst things they could say.', mtime: 2, aliases: ['NSTD'] },
	{ path: 'Books/Good to Great.md', title: 'Good to Great', text: '## The Hedgehog Concept\n\nThe hedgehog concept sits where three circles meet.\n\nThe flywheel builds momentum.', mtime: 1, tags: ['books/business'] },
	{ path: 'Books/Sapiens.md', title: 'Sapiens', text: 'The cognitive revolution started 70,000 years ago.\n\nSee [[Good to Great|a flywheel book]].', mtime: 4 },
	{ path: 'Daily/2026-11-30.md', title: '2026-11-30', text: '- Read about empathy\n- Café meeting with Zoë', mtime: 5 },
];

function engine(): SearchEngine {
	const e = new SearchEngine();
	for (const n of NOTES) e.upsert(n);
	return e;
}

function top(e: SearchEngine, q: string, mode: SearchMode = 'smart'): string | undefined {
	return e.search(q, { mode }).results[0]?.title;
}

describe('VS Code fuzzy scorer', () => {
	it('needs the letters in order', () => {
		expect(scoreFuzzy('Never split', 'nvr').score).toBeGreaterThan(0);
		expect(scoreFuzzy('Never split', 'rvn').score).toBe(0);
	});
	it('prefers word starts and runs', () => {
		expect(scoreFuzzy('split the', 'sp').score).toBeGreaterThan(scoreFuzzy('aspect', 'sp').score);
	});
	it('ranks a title prefix above a scattered title match', () => {
		expect(scoreItem('Sapiens', 'Books', 'sap').score).toBeGreaterThan(scoreItem('Sapiens', 'Books', 'sns').score);
	});
	it('falls back to the folder for path pieces', () => {
		const s = scoreItem('Sapiens', 'Books', 'books/sap');
		expect(s.score).toBeGreaterThan(0);
		expect(s.viaPath).toBe(true);
	});
});

describe('word helpers', () => {
	it('fold keeps length and strips accents', () => {
		expect(fold('Café Zoë')).toBe('cafe zoe');
		expect(fold('İstanbul').length).toBe('İstanbul'.length);
	});
	it('edit distance counts a swap as one edit', () => {
		expect(editDistance('conecpt', 'concept', 2)).toBe(1);
		expect(editDistance('cognitve', 'cognitive', 2)).toBe(1);
	});
	it('subsequence', () => {
		expect(isSubsequence('tctcl', 'tactical')).toBe(true);
		expect(isSubsequence('tlc', 'cat')).toBe(false);
	});
	it('strips Markdown for display', () => {
		expect(displayLine('- [ ] Use **bold** and [[Note|alias]] and [x](http://a)')).toBe('Use bold and alias and x');
	});
});

describe('query parsing', () => {
	it('reads mode prefixes, quotes, slashes and filters', () => {
		expect(parseQuery('f: sap').mode).toBe('files');
		expect(parseQuery('"tactical empathy"')).toMatchObject({ mode: 'exact', text: 'tactical empathy' });
		expect(parseQuery('/hedge.og/')).toMatchObject({ mode: 'regex', text: 'hedge.og' });
		expect(parseQuery('flywheel path:books tag:#business -sapiens')).toMatchObject({ text: 'flywheel', paths: ['books'], tags: ['business'], excludes: ['sapiens'] });
	});
});

describe('search modes', () => {
	const e = engine();
	it('word prefixes: "obs se al"', () => {
		const r = e.search('obs se al', { mode: 'prefix' }).results[0];
		expect(r?.title).toBe('Obsidian search alternatives research');
		expect(r?.titleRanges).toEqual([[0, 3], [9, 11], [16, 18]]);
	});
	it('files: scattered letters and aliases', () => {
		expect(top(e, 'nvr splt', 'files')).toBe('Never split the difference');
		expect(e.search('nstd', { mode: 'files' }).results[0]?.alias?.text).toBe('NSTD');
	});
	it('content: typos, swapped letters and partial words', () => {
		expect(top(e, 'cognitve revolution', 'content')).toBe('Sapiens');
		expect(top(e, 'hedgehog conecpt', 'content')).toBe('Good to Great');
		expect(top(e, 'tact emp', 'content')).toBe('Never split the difference');
	});
	it('content: whole word turns off fuzzy expansion', () => {
		expect(e.search('hedgehog conecpt', { mode: 'content', wholeWord: true }).results).toHaveLength(0);
	});
	it('content lines carry highlights and headings', () => {
		const line = e.search('tactical empathy', { mode: 'content' }).results[0]?.lines[0];
		expect(line?.text).toBe('Use tactical empathy to label emotions.');
		expect(line?.ranges).toEqual([[4, 12], [13, 20]]);
		expect(line?.headings).toEqual(['Negotiation']);
	});
	it('exact: literal phrase, case and whole word', () => {
		expect(top(e, 'accusation audit', 'exact')).toBe('Never split the difference');
		expect(e.search('Accusation', { mode: 'exact', matchCase: true }).results).toHaveLength(0);
		expect(e.search('hedge', { mode: 'exact', wholeWord: true }).results).toHaveLength(0);
	});
	it('regex: valid and invalid patterns', () => {
		expect(top(e, 'hedge\\w+ concept', 'regex')).toBe('Good to Great');
		expect(e.search('(unclosed', { mode: 'regex' }).error).toBeTruthy();
	});
	it('smart: titles, content and phrases together', () => {
		expect(top(e, 'sapns')).toBe('Sapiens');
		expect(top(e, 'obs se al')).toBe('Obsidian search alternatives research');
		expect(top(e, 'tactical empathy')).toBe('Never split the difference');
	});
	it('filters: folder, path, tag and exclude', () => {
		expect(e.search('flywheel', { folder: 'Books' }).results.map(r => r.title).sort()).toEqual(['Good to Great', 'Sapiens']);
		expect(e.search('flywheel tag:books').results.map(r => r.title)).toEqual(['Good to Great']);
		expect(e.search('flywheel tag:#books/business').results.map(r => r.title)).toEqual(['Good to Great']);
		expect(e.search('flywheel tag:business').results).toHaveLength(0);
		expect(e.search('flywheel -momentum').results.map(r => r.title)).toEqual(['Sapiens']);
		expect(e.search('empathy path:daily').results.map(r => r.title)).toEqual(['2026-11-30']);
	});
	it('diacritics: "cafe" finds "Café"', () => {
		expect(top(e, 'cafe zoe', 'content')).toBe('2026-11-30');
	});
});

describe('file types (#3, #4)', () => {
	const files: NoteInput[] = [
		{ path: 'Boards/Launch plan.canvas', title: 'Launch plan.canvas', text: canvasText(JSON.stringify({ nodes: [{ id: 'a', type: 'text', text: 'Pricing experiment' }, { id: 'b', type: 'group', label: 'Week one' }, { id: 'c', type: 'file', file: 'x.md' }], edges: [{ id: 'e', label: 'blocks' }] })), mtime: 6 },
		{ path: 'Bases/Reading list.base', title: 'Reading list.base', text: 'views:\n  - type: table\n    name: Unread books', mtime: 7 },
		{ path: 'Files/Invoice 2026.pdf', title: 'Invoice 2026.pdf', text: '', mtime: 8 },
		{ path: 'Files/scan.PDF', title: 'scan.PDF', text: '', mtime: 9 },
		{ path: 'Images/Cover.png', title: 'Cover.png', text: '', mtime: 10 },
		{ path: 'Images/Photo.jpg', title: 'Photo.jpg', text: '', mtime: 11 },
	];
	const e = engine();
	for (const f of files) e.upsert(f);
	const titles = (q: string, options = {}) => e.search(q, options).results.map(r => r.title);

	it('parses ext: in its forms', () => {
		expect(parseQuery('invoice ext:pdf').exts).toEqual(['pdf']);
		expect(parseQuery('ext:.PDF').exts).toEqual(['pdf']);
		expect(parseQuery('ext:png,jpg ext:png').exts).toEqual(['png', 'jpg']);
		expect(parseQuery('*.pdf').exts).toEqual(['pdf']);
		expect(parseQuery('*.pdf').text).toBe('');
	});
	it('finds canvases and bases by name and by their text', () => {
		expect(titles('launch plan')[0]).toBe('Launch plan.canvas');
		expect(titles('pricing experiment', { mode: 'content' })).toEqual(['Launch plan.canvas']);
		expect(titles('week one', { mode: 'content' })).toEqual(['Launch plan.canvas']);
		expect(titles('unread books', { mode: 'content' })).toEqual(['Reading list.base']);
		expect(titles('width', { mode: 'content' })).not.toContain('Launch plan.canvas');
	});
	it('keeps attachments out of plain searches unless asked', () => {
		expect(titles('invoice')).toEqual([]);
		expect(titles('invoice', { attachments: true })).toEqual(['Invoice 2026.pdf']);
		expect(titles('invoice ext:pdf')).toEqual(['Invoice 2026.pdf']);
	});
	it('lists every file of a type, newest first, when the query is only filters', () => {
		expect(titles('ext:pdf')).toEqual(['scan.PDF', 'Invoice 2026.pdf']);
		expect(titles('ext:png,jpg')).toEqual(['Photo.jpg', 'Cover.png']);
		expect(titles('*.canvas')).toEqual(['Launch plan.canvas']);
		expect(titles('ext:md path:books')).toEqual(['Sapiens', 'Never split the difference', 'Good to Great']);
		expect(titles('ext:pdf', { folder: 'Images' })).toEqual([]);
		expect(titles('-foo')).toEqual([]);
	});
});

describe('lower-priority folders (#5)', () => {
	const notes: NoteInput[] = [
		{ path: 'Archive/Budget 2024.md', title: 'Budget 2024', text: 'budget', mtime: 9 },
		{ path: 'Archive/Old/Budget 2023.md', title: 'Budget 2023', text: 'budget', mtime: 8 },
		{ path: 'Archive2/Budget notes.md', title: 'Budget notes', text: 'budget', mtime: 7 },
		{ path: 'Work/Planning.md', title: 'Planning', text: 'The budget is due Friday.', mtime: 1 },
	];
	const e = new SearchEngine();
	for (const n of notes) e.upsert(n);
	const paths = (q: string, lowPriority: string[], extra = {}) => e.search(q, { lowPriority, ...extra }).results.map(r => r.path);

	it('ranks notes in the folder and its subfolders after every other match', () => {
		expect(paths('budget', [])[0]).toBe('Archive/Budget 2024.md');
		const ranked = paths('budget', ['archive']);
		expect(ranked.slice(-2).sort()).toEqual(['Archive/Budget 2024.md', 'Archive/Old/Budget 2023.md']);
		expect(ranked.slice(0, 2)).toContain('Work/Planning.md');
	});
	it('leaves a sibling folder that shares the name prefix alone', () => {
		expect(paths('budget', ['archive']).indexOf('Archive2/Budget notes.md')).toBeLessThan(2);
	});
	it('does not demote a folder the search points into', () => {
		expect(paths('budget path:archive', ['archive'])[0]).toBe('Archive/Budget 2024.md');
		expect(paths('budget', ['archive'], { folder: 'Archive/Old' })).toEqual(['Archive/Old/Budget 2023.md']);
	});
	it('demotes in filter-only listings too', () => {
		expect(paths('ext:md', ['archive']).slice(-2).sort()).toEqual(['Archive/Budget 2024.md', 'Archive/Old/Budget 2023.md']);
	});
});

describe('canvas text', () => {
	it('keeps text cards and labels, and survives bad JSON', () => {
		expect(canvasText('{"nodes":[{"type":"text","text":" Hi "},{"type":"link","url":"https://a"}],"edges":[{"label":"to"}]}')).toBe('Hi\n\nto');
		expect(canvasText('not json')).toBe('');
		expect(canvasText('{}')).toBe('');
	});
});

describe('incremental index', () => {
	it('sees edits, renames and deletes', () => {
		const e = engine();
		e.upsert({ ...NOTES[3]!, text: 'Now about agriculture only.' });
		expect(e.search('cognitive', { mode: 'content' }).results).toHaveLength(0);
		expect(top(e, 'agriculture', 'content')).toBe('Sapiens');
		e.rename('Books/Sapiens.md', { ...NOTES[3]!, path: 'Books/Homo Deus.md', title: 'Homo Deus', text: 'Dataism.' });
		expect(top(e, 'homo', 'files')).toBe('Homo Deus');
		expect(e.search('sapiens', { mode: 'files' }).results).toHaveLength(0);
		e.remove('Books/Homo Deus.md');
		expect(e.search('dataism', { mode: 'content' }).results).toHaveLength(0);
	});
});
