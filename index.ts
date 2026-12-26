import { z } from "@oh-my-pi/omptype/zod";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import type { SessionEntry } from "@oh-my-pi/pi-coding-agent/session/session-entries";
import { jsx, nativeRendering } from "@oh-my-pi/pi-tui";
import { createDeltaStream, type Delta } from "./omomp-shared/context-delta.ts";
import { tr } from "./omomp-shared/i18n.ts";
import { GUIDANCE } from "./src/guidance.ts";
import { openFork, ternPane } from "./src/launch.ts";
import { parseForkPoints } from "./src/marker.ts";
import { forkList } from "./src/view.ts";

export const ROW_TYPE = "omp-fork-points";

const detailsSchema = z.object({ entryId: z.string(), items: z.array(z.string()) });

function active(ctx: ExtensionContext): boolean {
	return ctx.agent.kind === "main" && ctx.mode === "tui" && nativeRendering() && ternPane(process.env) !== undefined;
}

function wanted(ctx: ExtensionContext): Delta {
	return active(ctx) ? { kind: "text", body: GUIDANCE } : { kind: "none" };
}

export function lastReplyForkPoints(branch: readonly SessionEntry[]): z.infer<typeof detailsSchema> | undefined {
	for (let index = branch.length - 1; index >= 0; index--) {
		const entry = branch[index];
		if (entry?.type !== "message") continue;
		if (entry.message.role !== "assistant") return undefined;
		const text = entry.message.content.findLast((part) => part.type === "text");
		const items = text?.type === "text" ? parseForkPoints(text.text) : [];
		return items.length === 0 ? undefined : { entryId: entry.id, items: [...items] };
	}
	return undefined;
}

export default function ompForkPoints(pi: ExtensionAPI): void {
	const deltas = createDeltaStream("omp-fork-points/guidance");
	let main: ExtensionContext | undefined;

	async function fork(entryId: string, direction: string): Promise<void> {
		const ctx = main;
		if (ctx === undefined) return;
		try {
			const tern = ternPane(process.env);
			const sessionFile = ctx.sessionManager.getSessionFile();
			if (tern === undefined || sessionFile === undefined) throw new Error("no Tern pane or saved session");
			await openFork(tern, { sessionFile, entryId, direction, cwd: ctx.cwd });
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			pi.logger.warn("omp-fork-points could not open the fork", { error: reason });
			ctx.ui.notify(tr(`Could not open the fork: ${reason}`, `无法打开分叉：${reason}`), "error");
		}
	}

	pi.registerMessageRenderer(ROW_TYPE, (message) => {
		const details = detailsSchema.safeParse(message.details);
		if (!details.success || !nativeRendering()) return jsx("col", { hidden: true });
		return forkList(details.data.items, (direction) => void fork(details.data.entryId, direction));
	});

	pi.on("session_start", (_event, ctx) => {
		if (ctx.agent.kind === "main") main = ctx;
	});
	pi.on("session_switch", (_event, ctx) => {
		if (ctx.agent.kind === "main") main = ctx;
	});
	pi.on("turn_start", () => {
		deltas.turnStarted();
	});
	pi.on("before_agent_start", (event, ctx) => {
		if (event.reason === "revive") return;
		return deltas.atPrompt(ctx, wanted(ctx));
	});
	pi.on("tool_result", (_event, ctx) => deltas.afterTools(ctx, wanted(ctx)));
	pi.on("agent_end", (event, ctx) => {
		if (event.willContinue === true || !active(ctx)) return;
		const details = lastReplyForkPoints(ctx.sessionManager.getBranch());
		if (details === undefined) return;
		pi.sendMessage({ customType: ROW_TYPE, content: "", display: true, details, excludeFromContext: true }, { deliverAs: "nextTurn" });
	});
}
