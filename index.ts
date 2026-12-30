import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import type { SessionEntry } from "@oh-my-pi/pi-coding-agent/session/session-entries";
import { jsx, nativeRendering } from "@oh-my-pi/pi-tui";
import { createDeltaStream, type Delta } from "./omomp-shared/context-delta.ts";
import { tr } from "./omomp-shared/i18n.ts";
import { GUIDANCE } from "./src/guidance.ts";
import { openFork, ternPane } from "./src/launch.ts";
import { parseForkPoints } from "./src/marker.ts";
import { type ForkTarget, relay } from "./src/relay.ts";
import { installTernPlugin } from "./src/tern-plugin-install.ts";

const NAME = "omp-fork-points";

function active(ctx: ExtensionContext): boolean {
	return ctx.agent.kind === "main" && ctx.mode === "tui" && nativeRendering() && ternPane(process.env) !== undefined;
}

function wanted(ctx: ExtensionContext): Delta {
	return active(ctx) ? { kind: "text", body: GUIDANCE } : { kind: "none" };
}

export function findForkPoint(
	branch: readonly SessionEntry[],
	target: ForkTarget,
): { readonly entryId: string; readonly direction: string } | undefined {
	let remaining = target.repliesAfter;
	for (let index = branch.length - 1; index >= 0; index--) {
		const entry = branch[index];
		if (entry?.type !== "message" || entry.message.role !== "assistant") continue;
		const text = entry.message.content.findLast((part) => part.type === "text");
		const items = text?.type === "text" ? parseForkPoints(text.text) : [];
		if (items.length === 0) continue;
		if (remaining > 0) {
			remaining--;
			continue;
		}
		const direction = items[target.item];
		return direction === undefined ? undefined : { entryId: entry.id, direction };
	}
	return undefined;
}

export default function ompForkPoints(pi: ExtensionAPI): void {
	const deltas = createDeltaStream(`${NAME}/guidance`);

	function report(ctx: ExtensionContext, message: string, error: unknown): void {
		const reason = error instanceof Error ? error.message : String(error);
		pi.logger.warn(message, { error: reason });
		ctx.ui.notify(tr(`Fork buttons: ${reason}`, `分叉按钮：${reason}`), "error");
	}

	async function fork(ctx: ExtensionContext, target: ForkTarget): Promise<void> {
		try {
			const tern = ternPane(process.env);
			const sessionFile = ctx.sessionManager.getSessionFile();
			if (tern === undefined || sessionFile === undefined) throw new Error("no Tern pane or saved session");
			const point = findForkPoint(ctx.sessionManager.getBranch(), target);
			if (point === undefined) throw new Error("the follow-up is not in this session");
			await openFork(tern, { sessionFile, ...point, cwd: ctx.cwd });
		} catch (error) {
			report(ctx, "omp-fork-points could not open the fork", error);
		}
	}

	function start(ctx: ExtensionContext): void {
		if (!active(ctx)) return;
		ctx.ui.setWidget(NAME, () => relay((target) => void fork(ctx, target)));
		installTernPlugin().catch((error) => report(ctx, "omp-fork-points could not install its Tern plugin", error));
	}

	pi.registerMessageRenderer(NAME, () => jsx("col", { hidden: true }));
	pi.on("session_start", (_event, ctx) => start(ctx));
	pi.on("session_switch", (_event, ctx) => start(ctx));
	pi.on("turn_start", () => {
		deltas.turnStarted();
	});
	pi.on("before_agent_start", (event, ctx) => {
		if (event.reason === "revive") return;
		return deltas.atPrompt(ctx, wanted(ctx));
	});
	pi.on("tool_result", (_event, ctx) => deltas.afterTools(ctx, wanted(ctx)));
}
