export const OPEN = "<!-- fork -->";
export const CLOSE = "<!-- /fork -->";

const ITEM = /^[-*+]\s+(.*)$/;

export function parseForkPoints(text: string): readonly string[] {
	const body = text.trimEnd();
	if (!body.endsWith(CLOSE)) return [];
	const start = body.lastIndexOf(OPEN);
	if (start === -1) return [];
	const items: string[] = [];
	for (const line of body.slice(start + OPEN.length, -CLOSE.length).split("\n")) {
		const text = line.trim();
		if (text === "") continue;
		const item = ITEM.exec(line)?.[1]?.trim();
		if (item !== undefined) {
			if (item !== "") items.push(item);
			continue;
		}
		const last = items.pop();
		if (last === undefined) return [];
		items.push(`${last} ${text}`);
	}
	return items;
}
