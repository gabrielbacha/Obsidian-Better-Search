// The searchable text of a .canvas file (JSON Canvas): text cards and the
// labels of groups and arrows, one per line. The raw JSON would make every
// canvas match words like "node" or "width".

interface CanvasNode { type?: unknown; text?: unknown; label?: unknown }
interface CanvasEdge { label?: unknown }

export function canvasText(json: string): string {
	let data: { nodes?: unknown; edges?: unknown };
	try {
		data = JSON.parse(json) as { nodes?: unknown; edges?: unknown };
	} catch {
		return '';
	}
	const out: string[] = [];
	const push = (value: unknown) => {
		if (typeof value === 'string' && value.trim()) out.push(value.trim());
	};
	if (Array.isArray(data?.nodes)) {
		for (const node of data.nodes as CanvasNode[]) {
			if (node?.type === 'text') push(node.text);
			push(node?.label);
		}
	}
	if (Array.isArray(data?.edges)) for (const edge of data.edges as CanvasEdge[]) push(edge?.label);
	return out.join('\n\n');
}
