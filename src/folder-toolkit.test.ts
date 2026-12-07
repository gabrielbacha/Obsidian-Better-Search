import { describe, expect, it } from 'vitest';
import { folderToolkitStatus } from './folder-toolkit';

const app = (plugin: unknown, installed = plugin !== null) => ({
	plugins: {
		getPlugin: (id: string) => (id === 'folder-toolkit' ? plugin : null),
		manifests: installed ? { 'folder-toolkit': { id: 'folder-toolkit' } } : {},
	},
});

describe('folderToolkitStatus', () => {
	it('reports a missing plugin', () => {
		expect(folderToolkitStatus(app(null))).toEqual({ state: 'missing', focused: null });
		expect(folderToolkitStatus({})).toEqual({ state: 'missing', focused: null });
		expect(folderToolkitStatus(null)).toEqual({ state: 'missing', focused: null });
	});

	it('reports an installed plugin that is turned off', () => {
		expect(folderToolkitStatus(app(null, true))).toEqual({ state: 'disabled', focused: null });
	});

	it('reports a version without the focus API as outdated', () => {
		expect(folderToolkitStatus(app({}))).toEqual({ state: 'outdated', focused: null });
	});

	it('reads the focused folder', () => {
		let focused: string | null = 'Projects/Alpha';
		const plugin = { getFocusedFolder() { return focused; } };
		expect(folderToolkitStatus(app(plugin))).toEqual({ state: 'ready', focused: 'Projects/Alpha' });
		focused = null;
		expect(folderToolkitStatus(app(plugin))).toEqual({ state: 'ready', focused: null });
		focused = '/';
		expect(folderToolkitStatus(app(plugin))).toEqual({ state: 'ready', focused: null });
	});
});
