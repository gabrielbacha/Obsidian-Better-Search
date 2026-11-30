// Main-thread side of the search worker. Only one search runs at a time:
// while it runs, newer queries replace each other, so fast typing never
// builds a queue and the last query always wins.
import type { NoteInput, SearchOptions, SearchResponse } from '../engine/types';
import type { FromWorker, ToWorker } from './protocol';
import workerSource from 'virtual:search-worker';

interface Pending {
	query: string;
	options: Partial<SearchOptions>;
	resolve: (r: SearchResponse | null) => void;
}

export class SearchClient {
	private worker: Worker;
	private url: string;
	private nextId = 1;
	private running: { id: number; resolve: Pending['resolve'] } | null = null;
	private waiting: Pending | null = null;
	/** Notes in the index; updated as batches finish. */
	indexed = 0;
	onIndexed: (notes: number) => void = () => {};

	constructor() {
		this.url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
		this.worker = new Worker(this.url, { name: 'better-search' });
		this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data);
	}

	upsert(notes: NoteInput[]): void {
		if (notes.length) this.send({ type: 'upsert', notes });
	}

	remove(path: string): void {
		this.send({ type: 'remove', path });
	}

	rename(oldPath: string, note: NoteInput): void {
		this.send({ type: 'rename', oldPath, note });
	}

	clear(): void {
		this.send({ type: 'clear' });
	}

	/** Resolves with the response, or null when a newer query replaced this one. */
	search(query: string, options: Partial<SearchOptions>): Promise<SearchResponse | null> {
		return new Promise(resolve => {
			if (this.running) {
				this.waiting?.resolve(null);
				this.waiting = { query, options, resolve };
				return;
			}
			this.start({ query, options, resolve });
		});
	}

	destroy(): void {
		this.running?.resolve(null);
		this.waiting?.resolve(null);
		this.worker.terminate();
		URL.revokeObjectURL(this.url);
	}

	private start(p: Pending): void {
		const id = this.nextId++;
		this.running = { id, resolve: p.resolve };
		this.send({ type: 'search', id, query: p.query, options: p.options });
	}

	private send(message: ToWorker): void {
		this.worker.postMessage(message);
	}

	private receive(m: FromWorker): void {
		if (m.type === 'indexed') {
			this.indexed = m.notes;
			this.onIndexed(m.notes);
			return;
		}
		if (this.running?.id !== m.id) return;
		const done = this.running;
		this.running = null;
		if (this.waiting) {
			// A newer query is waiting: this result is already stale.
			done.resolve(null);
			const next = this.waiting;
			this.waiting = null;
			this.start(next);
		} else done.resolve(m.response);
	}
}
