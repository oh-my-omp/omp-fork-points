import { type JSXNode, jsx } from "@oh-my-pi/pi-tui";
import { tr } from "../omomp-shared/i18n.ts";

export type ForkTarget = { readonly repliesAfter: number; readonly item: number };

const ACTION = /^fork:(\d+):(\d+)$/;

export function relay(onFork: (target: ForkTarget) => void): JSXNode {
	return jsx("col", {
		role: "omp-fork-points.relay",
		title: tr("en", "zh"),
		hidden: true,
		onAction: (act: string) => {
			const match = ACTION.exec(act);
			if (match !== null) onFork({ repliesAfter: Number(match[1]), item: Number(match[2]) });
		},
	});
}
