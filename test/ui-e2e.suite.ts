import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { defineUiE2eSuite, type TernMatchedElement, type TernScreen, type TuiScreen, type TuiTextMatch } from "../omomp-shared/ui-e2e.ts";

const OLD_ROWS = { kind: "message-renderer", file: "index.ts", name: "omp-fork-points" } as const;
const RELAY = { kind: "widget", file: "index.ts", name: "omp-fork-points" } as const;
const SESSION_FILE = "fork-points-replay.jsonl";
const REPLY_HEAD = "Implemented the parser change.";
const FOLLOW_UP_1 = "Add a regression test for empty input";
const FOLLOW_UP_2 = "Measure startup time before and after";
const MARKED_REPLY = `${REPLY_HEAD}\n\n<!-- fork -->\n\n- ${FOLLOW_UP_1}\n- ${FOLLOW_UP_2}\n\n<!-- /fork -->`;

function tuiText(screen: TuiScreen, text: string): TuiTextMatch {
	const match = screen.findText(text)[0];
	assert.ok(match !== undefined, `${JSON.stringify(text)} is not on the terminal screen\n${screen.dumpAnnotated()}`);
	return match;
}

async function ternText(screen: TernScreen, selector: string, text: string): Promise<TernMatchedElement> {
	const deadline = Date.now() + 5_000;
	let found = await screen.findByText(selector, text);
	while (found === undefined && Date.now() < deadline) {
		await Bun.sleep(100);
		found = await screen.findByText(selector, text);
	}
	assert.ok(found !== undefined, `no ${selector} shows ${JSON.stringify(text)} in Tern`);
	const [, , width, height] = found.computed.rect;
	assert.ok(found.computed.visible && width > 0 && height > 0, `${selector} with ${JSON.stringify(text)} is not visible in Tern`);
	return found;
}

async function assertFollowUpsOnce(screen: TernScreen): Promise<void> {
	const first = await ternText(screen, ".sf-md li", FOLLOW_UP_1);
	const second = await ternText(screen, ".sf-md li", FOLLOW_UP_2);
	assert.ok(first.computed.rect[1] < second.computed.rect[1], "follow-ups are not stacked in order");
	for (const text of [FOLLOW_UP_1, FOLLOW_UP_2]) {
		const shown = (await screen.tree(".sf-md li")).filter((node) => node.text.includes(text));
		assert.equal(shown.length, 1, `${JSON.stringify(text)} is shown ${shown.length} times in Tern`);
	}
	assert.equal((await screen.tree('[data-role="omp-fork-points.list"]')).length, 0, "a second follow-up list is shown in Tern");
}

function replaySession(cwd: string): string {
	const at = (second: number): string => new Date(Date.UTC(2026, 11, 26, 9, 0, second)).toISOString();
	const usage = {
		input: 1,
		output: 1,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 2,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	};
	const entries = [
		{ type: "session", version: 3, id: "01a26a27-0000-7000-8000-0000000f04c1", timestamp: at(0), cwd },
		{
			type: "message",
			id: "fp000001",
			parentId: null,
			timestamp: at(1),
			message: { role: "user", content: [{ type: "text", text: "Summarize next steps" }], timestamp: Date.parse(at(1)) },
		},
		{
			type: "message",
			id: "fp000002",
			parentId: "fp000001",
			timestamp: at(2),
			message: {
				role: "assistant",
				content: [{ type: "text", text: MARKED_REPLY }],
				api: "openai-completions",
				provider: "scripted",
				model: "main",
				usage,
				stopReason: "stop",
				timestamp: Date.parse(at(2)),
			},
		},
		{
			type: "custom_message",
			id: "fp000003",
			parentId: "fp000002",
			timestamp: at(3),
			customType: "omp-fork-points",
			content: "",
			display: true,
			details: { entryId: "fp000002", items: [FOLLOW_UP_1, FOLLOW_UP_2] },
			excludeFromContext: true,
		},
	];
	return `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`;
}

export default defineUiE2eSuite({
	scenarios: [
		{
			id: "follow-ups-in-tern",
			covers: [RELAY],
			backends: ["tern"],
			env: { TERN_PANE: "1", TERN_EXE: "/bin/echo", TERN_PANE_SOCKET: "/tmp/tern-e2e.sock" },
			provider: { kind: "by-model", turns: { main: [{ text: MARKED_REPLY }] } },
			steps: [
				{ kind: "type", text: "finish the change" },
				{ kind: "key", combo: "Enter" },
				{ kind: "expect-text", text: REPLY_HEAD },
				{ kind: "expect-text", text: FOLLOW_UP_1 },
				{ kind: "expect-text", text: FOLLOW_UP_2 },
			],
			activationMarkers: [REPLY_HEAD, FOLLOW_UP_1, FOLLOW_UP_2],
			assertCommon({ requests }) {
				assert.equal(requests.length, 1, `expected 1 model request, got ${requests.length}`);
				const body = requests[0]?.body ?? "";
				assert.ok(body.includes("omp-fork-points/guidance"), "guidance delta was not sent to the model in Tern");
				assert.ok(body.includes("<!-- fork -->"), "fork marker instructions were not sent to the model in Tern");
			},
			async assertTern({ screen }) {
				await assertFollowUpsOnce(screen);
			},
		},
		{
			id: "old-button-rows-replay",
			covers: [OLD_ROWS],
			session: { kind: "resume", file: SESSION_FILE },
			async fixture(context) {
				await writeFile(path.join(context.cwd, SESSION_FILE), replaySession(context.cwd));
				return undefined;
			},
			provider: { kind: "by-model", turns: {} },
			steps: [
				{ kind: "expect-text", text: REPLY_HEAD },
				{ kind: "expect-text", text: FOLLOW_UP_1 },
				{ kind: "expect-text", text: FOLLOW_UP_2 },
			],
			activationMarkers: [REPLY_HEAD, FOLLOW_UP_1, FOLLOW_UP_2],
			assertCommon({ requests }) {
				assert.equal(requests.length, 0, "replaying the saved session sent a model request");
			},
			assertTui({ screen }) {
				const head = tuiText(screen, REPLY_HEAD);
				const first = tuiText(screen, FOLLOW_UP_1);
				const second = tuiText(screen, FOLLOW_UP_2);
				assert.ok(head.row < first.row && first.row < second.row, `reply lines are out of order\n${screen.dumpAnnotated()}`);
				assert.equal(screen.findText("<!-- fork -->").length, 0, `opening comment marker leaked in TUI\n${screen.dumpAnnotated()}`);
				assert.equal(screen.findText("<!-- /fork -->").length, 0, `closing comment marker leaked in TUI\n${screen.dumpAnnotated()}`);
				assert.equal(screen.findText("Fork").length, 0, `Fork button leaked into plain terminal\n${screen.dumpAnnotated()}`);
			},
			async assertTern({ screen }) {
				await assertFollowUpsOnce(screen);
			},
		},
	],
	exemptions: [
		{ ...RELAY, backends: ["tui"], reason: "The relay exists only inside a Tern pane." },
		{
			kind: "tern-stylesheet",
			file: "tern/fork-points.css",
			name: "fork-points.css",
			reason: "Headless Tern loads no plugins, so the buttons this sheet styles are never drawn there.",
		},
	],
});
