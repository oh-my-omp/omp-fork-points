import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import { SessionManager } from "@oh-my-pi/pi-coding-agent/session/session-manager";

const OPEN_TIMEOUT_MS = 10_000;

export type TernPane = { readonly pane: string; readonly exe: string };

export function ternPane(env: NodeJS.ProcessEnv): TernPane | undefined {
	const pane = env.TERN_PANE?.trim();
	const exe = env.TERN_EXE?.trim();
	if (!env.TERN_PANE_SOCKET?.trim() || !pane || !/^\d+$/.test(pane) || !exe) return undefined;
	const console = exe.replace(/\.exe$/i, ".com");
	return { pane, exe: console !== exe && existsSync(console) ? console : exe };
}

export function quoteWord(word: string): string {
	return `'${word.replaceAll("'", "'\\''").replaceAll('"', () => "'$'\\x22''")}'`;
}

export function launchCommand(omp: string, sessionFile: string, direction: string): readonly string[] {
	const prompt = /^[-@/]/.test(direction) ? ` ${direction}` : direction;
	const line = [omp, "--resume", sessionFile, prompt].map(quoteWord).join(" ");
	return [omp, "bash", "-c", line];
}

export async function cutSession(sourceFile: string, entryId: string): Promise<string> {
	const manager = await SessionManager.open(sourceFile, undefined, undefined, {
		suppressBreadcrumb: true,
		throwIfMissing: true,
	});
	try {
		const file = manager.createBranchedSession(entryId, { trigger: "fork", copyArtifacts: true });
		if (file === undefined) throw new Error("the session is not saved to disk");
		return file;
	} finally {
		await manager.close();
	}
}

export async function openFork(
	tern: TernPane,
	fork: { readonly sessionFile: string; readonly entryId: string; readonly direction: string; readonly cwd: string },
): Promise<void> {
	const file = await cutSession(fork.sessionFile, fork.entryId);
	const command = launchCommand(process.execPath, file, fork.direction);
	await promisify(execFile)(tern.exe, ["split", tern.pane, "right", "--json", "--cwd", fork.cwd, "--", ...command], {
		timeout: OPEN_TIMEOUT_MS,
		windowsHide: true,
	});
}
