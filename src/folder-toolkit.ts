// Works together with Folder Toolkit (a companion plugin): search only the
// folder focused in its file explorer. No Obsidian imports, so it is testable.

export const FOLDER_TOOLKIT_ID = 'folder-toolkit';
/** Fired by Folder Toolkit on the workspace when the focused folder changes. */
export const FOCUS_CHANGE_EVENT = 'folder-toolkit:focus-change';
export const FOLDER_TOOLKIT_INSTALL_URL = 'obsidian://show-plugin?id=folder-toolkit';

export interface FolderToolkitStatus {
	/** missing: not installed. disabled: installed, turned off. outdated: on, but too old to share its focus. */
	state: 'missing' | 'disabled' | 'outdated' | 'ready';
	/** The focused folder, or null when none is focused or Folder Toolkit is not ready. */
	focused: string | null;
}

interface PluginRegistry {
	getPlugin?: (id: string) => unknown;
	manifests?: Record<string, unknown>;
}

/** `app.plugins` is not in Obsidian's public typings, so every part of it is checked before use. */
export function folderToolkitStatus(app: unknown): FolderToolkitStatus {
	const registry = (app as { plugins?: PluginRegistry } | null)?.plugins;
	const plugin = typeof registry?.getPlugin === 'function' ? registry.getPlugin(FOLDER_TOOLKIT_ID) : null;
	if (plugin) {
		const getFocusedFolder = (plugin as { getFocusedFolder?: unknown }).getFocusedFolder;
		if (typeof getFocusedFolder !== 'function') return { state: 'outdated', focused: null };
		const focused: unknown = getFocusedFolder.call(plugin);
		return { state: 'ready', focused: typeof focused === 'string' && focused !== '' && focused !== '/' ? focused : null };
	}
	if (registry?.manifests?.[FOLDER_TOOLKIT_ID]) return { state: 'disabled', focused: null };
	return { state: 'missing', focused: null };
}
