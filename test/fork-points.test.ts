import { afterEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { SessionManager } from "@oh-my-pi/pi-coding-agent/session/session-manager";
import { findForkPoint } from "../index.ts";
import { cutSession, launchCommand } from "../src/launch.ts";
import { parseForkPoints } from "../src/marker.ts";

const dirs: string[] = [];
afterEach(async () => {
	for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

const block = (list: string) => `Done.\n\n<!-- fork -->\n\n${list}\n\n<!-- /fork -->`;

test("a closing block yields its bullets, wrapped lines joined", () => {
	expect(parseForkPoints(`${block("- one\n  more\n* `two`")}\n`)).toEqual(["one more", "`two`"]);
	expect(parseForkPoints(block("- only"))).toEqual(["only"]);
});

test("a block that does not end the reply, is unclosed or is empty yields nothing", () => {
	expect(parseForkPoints(`${block("- one")}\n\nMore prose.`)).toEqual([]);
	expect(parseForkPoints("<!-- fork -->\n- one")).toEqual([]);
	expect(parseForkPoints(block(""))).toEqual([]);
	expect(parseForkPoints(block("prose"))).toEqual([]);
});

test("the launch line survives a POSIX shell without containing a double quote", async () => {
	const direction = `fix "a b" and it's $HOME \`x\` C:\\dir\\`;
	const [, , , line] = launchCommand("printf", "/tmp/s p.jsonl", direction);
	expect(line).not.toContain('"');
	const out = await Bun.$`bash -c ${line?.replace("'printf'", "printf '%s\\n' --")}`.text();
	expect(out.split("\n").slice(-3, -1)[0]).toBe("/tmp/s p.jsonl");
	expect(out.trimEnd().endsWith(direction)).toBe(true);
});

test("a cut keeps the history through the marked reply and leaves the source alone", async () => {
	const dir = await mkdtemp("/tmp/omp-fork-points-");
	dirs.push(dir);
	const source = SessionManager.create(dir, dir);
	const reply = (text: string) =>
		source.appendMessage({
			role: "assistant",
			content: [{ type: "text", text }],
			api: "openai-completions",
			provider: "test",
			model: "test",
			usage: {
				input: 0,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 0,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
			stopReason: "stop",
			timestamp: Date.now(),
		});
	source.appendMessage({ role: "user", content: "first question", timestamp: Date.now() });
	reply(block("- next"));
	source.appendMessage({ role: "user", content: "later question", timestamp: Date.now() });
	reply("later answer");
	reply(block("- newer one\n- newer two"));
	expect(findForkPoint(source.getBranch(), { repliesAfter: 0, item: 1 })?.direction).toBe("newer two");
	expect(findForkPoint(source.getBranch(), { repliesAfter: 0, item: 2 })).toBeUndefined();
	expect(findForkPoint(source.getBranch(), { repliesAfter: 2, item: 0 })).toBeUndefined();
	const point = findForkPoint(source.getBranch(), { repliesAfter: 1, item: 0 });
	await source.flush();
	const file = source.getSessionFile();
	if (file === undefined || point === undefined) throw new Error("the fixture session has no file or fork point");
	const before = await readFile(file, "utf8");

	const cut = await readFile(await cutSession(file, point.entryId), "utf8");

	expect(point.direction).toBe("next");
	expect(cut).toContain("first question");
	expect(cut).toContain("<!-- /fork -->");
	expect(cut).not.toContain("later question");
	expect(await readFile(file, "utf8")).toBe(before);
	expect(join(file, "..")).toBe(dir);
});
