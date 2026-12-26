import { type JSXNode, jsx } from "@oh-my-pi/pi-tui";
import { tr } from "../omomp-shared/i18n.ts";

const ACTION = "fork:";

export function forkList(items: readonly string[], onFork: (direction: string) => void): JSXNode {
	return jsx("col", {
		role: "omp-fork-points.list",
		gap: "xs",
		onAction: (act: string) => {
			if (!act.startsWith(ACTION)) return;
			const direction = items[Number(act.slice(ACTION.length))];
			if (direction !== undefined) onFork(direction);
		},
		children: items.map((item, index) =>
			jsx(
				"row",
				{
					role: "omp-fork-points.item",
					gap: "sm",
					align: "center",
					children: [
						jsx("text", { text: "•" }, "bullet"),
						jsx("md", { text: item }, "text"),
						jsx(
							"button",
							{
								role: "omp-fork-points.fork",
								text: tr("Fork", "分叉"),
								icon: "branch",
								size: "sm",
								title: tr("Fork at this reply and start on this", "从这条回复分叉并开始做这件事"),
								actions: { click: `${ACTION}${index}` },
							},
							"fork",
						),
					],
				},
				String(index),
			),
		),
	});
}
