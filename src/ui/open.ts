// Open a result at its match, or insert a link to it.
import { type App, MarkdownView, type PaneType, TFile } from 'obsidian';
import { fold } from '../engine/text';
import type { LineMatch } from '../engine/types';

export type OpenTarget = false | PaneType;

/**
 * Open the note and select the match. Obsidian's own search opens results
 * with the `match` ephemeral state, which scrolls to and highlights a range.
 */
export async function openResult(app: App, path: string, line: LineMatch | undefined, target: OpenTarget): Promise<void> {
	const file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) return;
	const leaf = app.workspace.getLeaf(target);
	if (!line) {
		await leaf.openFile(file, { active: true });
		return;
	}
	const text = await app.vault.cachedRead(file);
	const range = rawRange(text, line);
	await leaf.openFile(file, { active: true, eState: range ? { match: { content: text, matches: [range] } } : { line: line.line } });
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
