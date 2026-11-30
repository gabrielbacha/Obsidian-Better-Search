// Messages between the plugin (main thread) and the search worker.
import type { NoteInput, SearchOptions, SearchResponse } from '../engine/types';

export type ToWorker =
	| { type: 'upsert'; notes: NoteInput[] }
	| { type: 'remove'; path: string }
	| { type: 'rename'; oldPath: string; note: NoteInput }
	| { type: 'clear' }
	| { type: 'search'; id: number; query: string; options: Partial<SearchOptions> };

export type FromWorker =
	| { type: 'indexed'; notes: number }
	| { type: 'result'; id: number; response: SearchResponse };
