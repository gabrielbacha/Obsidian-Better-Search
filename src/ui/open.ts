// Open a result at its match, or insert a link to it.
import { type App, MarkdownView, type PaneType, TFile, type WorkspaceLeaf } from 'obsidian';
import { fold } from '../engine/text';
import type { LineMatch } from '../engine/types';

export type OpenTarget = false | PaneType;

/**
 * Open the note and select the match. Obsidian's own search opens results
 * with the `match` ephemeral state, which scrolls to and highlights a range.
 */
export async function openResult(app: App, path: string, line: LineMatch | undefined, target: OpenTarget, active = true): Promise<void> {
	const file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) return;
	// Canvases, bases and attachments open in their own views, which take no line position.
	if (file.extension !== 'md') line = undefined;
	const text = line ? await app.vault.cachedRead(file) : '';
	const range = line ? rawRange(text, line) : undefined;
	const eState = !line ? undefined : range ? { match: { content: text, matches: [range] } } : { line: line.line };
	await openFileIn(app, file, target, active, eState);
}

/**
 * Open a file in the target pane. With `active` false the note opens in the
 * background, like a browser's Cmd/Ctrl+click: `getLeaf` makes the new tab
 * active, so the tab that was active before is put back without taking focus.
 */
export async function openFileIn(app: App, file: TFile, target: OpenTarget, active = true, eState?: Record<string, unknown>): Promise<void> {
	const previous: WorkspaceLeaf | null = active ? null : app.workspace.getMostRecentLeaf();
	const leaf = app.workspace.getLeaf(target);
	await leaf.openFile(file, { active, eState });
	if (previous && previous !== leaf) app.workspace.setActiveLeaf(previous, { focus: false });
}

/** Character range in the raw file from the line's first to its last highlighted word. */
function rawRange(text: string, line: LineMatch): [number, number] | undefined {
	const lines = text.split('\n');
	let offset = 0;
	for (let i = 0; i < line.line; i++) offset += (lines[i]?.length ?? 0) + 1;
	const raw = fold(lines[line.line] ?? '');
	const first = line.ranges[0];
	const last = line.ranges[line.ranges.length - 1];
	if (!first || !last) return [offset, offset + raw.length];
	const firstWord = fold(line.text.slice(first[0], first[1]));
	const lastWord = fold(line.text.slice(last[0], last[1]));
	const start = raw.indexOf(firstWord);
	if (start < 0) return [offset, offset + raw.length];
	const lastAt = raw.indexOf(lastWord, start);
	const end = lastAt >= 0 ? lastAt + lastWord.length : start + firstWord.length;
	return [offset + start, offset + end];
}

/** Insert a link to the note at the cursor of the active editor. */
export function insertLink(app: App, path: string): boolean {
	const file = app.vault.getAbstractFileByPath(path);
	const view = app.workspace.getActiveViewOfType(MarkdownView);
	if (!(file instanceof TFile) || !view) return false;
	view.editor.replaceSelection(app.fileManager.generateMarkdownLink(file, view.file?.path ?? ''));
	return true;
}
