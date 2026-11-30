// Web Worker that owns the search engine. Bundled into main.js as a string
// and started from a Blob URL, so the plugin ships as one file.
import { SearchEngine } from '../engine/engine';
import type { FromWorker, ToWorker } from './protocol';

let engine = new SearchEngine();
const post = (message: FromWorker) => (self as unknown as Worker).postMessage(message);

self.onmessage = (event: MessageEvent<ToWorker>) => {
	const m = event.data;
	switch (m.type) {
		case 'upsert':
			for (const note of m.notes) engine.upsert(note);
			post({ type: 'indexed', notes: engine.index.noteCount });
			break;
		case 'remove':
			engine.remove(m.path);
			break;
		case 'rename':
			engine.rename(m.oldPath, m.note);
			break;
		case 'clear':
			engine = new SearchEngine();
			break;
		case 'search':
			post({ type: 'result', id: m.id, response: engine.search(m.query, m.options) });
			break;
	}
};
