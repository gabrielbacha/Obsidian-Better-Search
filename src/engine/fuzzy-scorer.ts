// Port of the quick-open scorer of Visual Studio Code
// (src/vs/base/common/fuzzyScorer.ts, Copyright (c) Microsoft Corporation, MIT License).
// The query's characters must appear in the target in order. Matches at the
// start of a word, after a separator, on a capital letter or in a run of
// consecutive characters score higher.
import type { Range } from './types';
import { fold } from './text';

const NO_MATCH = 0;

function separatorBonus(code: number): number {
	switch (code) {
		case 47: // /
		case 92: // \
			return 5;
		case 95: // _
		case 45: // -
		case 46: // .
		case 32: // space
		case 39: // '
		case 34: // "
		case 58: // :
			return 4;
		default:
			return 0;
	}
}

function isUpper(code: number): boolean {
	return code >= 65 && code <= 90;
}

function charScore(qc: string, qcl: string, target: string, targetLower: string, j: number, seq: number): number {
	if (qcl !== targetLower[j]) return 0;
	let score = 1;
	if (seq > 0) score += Math.min(seq, 3) * 6 + Math.max(0, seq - 3) * 3;
	if (qc === target[j]) score += 1;
	if (j === 0) score += 8;
	else {
		const sep = separatorBonus(target.charCodeAt(j - 1));
		if (sep) score += sep;
		else if (isUpper(target.charCodeAt(j)) && seq === 0) score += 2;
	}
	return score;
}

/**
 * Score `query` against `target`. Returns 0 when the characters do not
 * appear in order. `positions` are the matched target indices.
 */
export function scoreFuzzy(target: string, query: string, targetLower = target.toLowerCase(), queryLower = query.toLowerCase()): { score: number; positions: number[] } {
	const n = query.length;
	const m = target.length;
	if (!n || n > m) return { score: 0, positions: [] };
	const scores = new Int32Array(n * m);
	const matches = new Int32Array(n * m);
	for (let i = 0; i < n; i++) {
		const offset = i * m;
		const prevOffset = offset - m;
		const qc = query[i] ?? '';
		const qcl = queryLower[i] ?? '';
		for (let j = 0; j < m; j++) {
			const x = offset + j;
			const left = j > 0 ? (scores[x - 1] ?? 0) : 0;
			const diag = i > 0 && j > 0 ? (scores[prevOffset + j - 1] ?? 0) : 0;
			const seq = i > 0 && j > 0 ? (matches[prevOffset + j - 1] ?? 0) : 0;
			const score = !diag && i > 0 ? 0 : charScore(qc, qcl, target, targetLower, j, seq);
			if (score && diag + score >= left) {
				matches[x] = seq + 1;
				scores[x] = diag + score;
			} else {
				matches[x] = NO_MATCH;
				scores[x] = left;
			}
		}
	}
	const positions: number[] = [];
	let i = n - 1;
	let j = m - 1;
	while (i >= 0 && j >= 0) {
		if (matches[i * m + j] === NO_MATCH) j--;
		else {
			positions.push(j);
			i--;
			j--;
		}
	}
	return { score: scores[n * m - 1] ?? 0, positions: positions.reverse() };
}

const LABEL_PREFIX_SCORE = 1 << 17;
const LABEL_SCORE = 1 << 16;

export interface ItemScore {
	score: number;
	/** Matched ranges in the label. */
	labelRanges: Range[];
	/** True when at least one piece matched only through the path. */
	viaPath: boolean;
}

function toRanges(positions: number[]): Range[] {
	const out: Range[] = [];
	for (const p of positions) {
		const last = out[out.length - 1];
		if (last && last[1] === p) last[1] = p + 1;
		else out.push([p, p + 1]);
	}
	return out;
}

function scorePiece(label: string, labelLower: string, pathLabel: string, piece: string): { score: number; ranges: Range[]; viaPath: boolean } {
	const pieceLower = fold(piece);
	if (!piece.includes('/')) {
		const l = scoreFuzzy(label, piece, labelLower, pieceLower);
		if (l.score) {
			if (labelLower.startsWith(pieceLower)) {
				return { score: LABEL_PREFIX_SCORE + Math.round((piece.length / label.length) * 100) + l.score, ranges: [[0, piece.length]], viaPath: false };
			}
			return { score: LABEL_SCORE + l.score, ranges: toRanges(l.positions), viaPath: false };
		}
	}
	const p = scoreFuzzy(pathLabel, piece, fold(pathLabel), pieceLower);
	if (!p.score) return { score: 0, ranges: [], viaPath: true };
	const labelStart = pathLabel.length - label.length;
	return { score: p.score, ranges: toRanges(p.positions.filter(x => x >= labelStart).map(x => x - labelStart)), viaPath: true };
}

/**
 * Score a note title (label) inside its path (folder + "/" + title), the way
 * VS Code scores a file in quick open. Space-separated pieces must all match.
 */
export function scoreItem(label: string, folder: string, query: string): ItemScore {
	const pieces = query.split(/\s+/u).filter(Boolean);
	if (!pieces.length) return { score: 0, labelRanges: [], viaPath: false };
	const labelLower = fold(label);
	const pathLabel = folder ? `${folder}/${label}` : label;
	let score = 0;
	let viaPath = false;
	const ranges: Range[] = [];
	for (const piece of pieces) {
		const s = scorePiece(label, labelLower, pathLabel, piece);
		if (!s.score) return { score: 0, labelRanges: [], viaPath: false };
		score += s.score;
		viaPath ||= s.viaPath;
		ranges.push(...s.ranges);
	}
	return { score, labelRanges: ranges, viaPath };
}
