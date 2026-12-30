import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findTern, pluginCopyMatches, type TernResult } from "../omomp-shared/tern-plugin.ts";

const ID = "omp-fork-points";
const BUNDLE_DIR = fileURLToPath(new URL("../tern", import.meta.url));

function unwrap<T>(result: TernResult<T>): T {
	if (result.ok) return result.value;
	throw new Error(result.error.message);
}

async function install(): Promise<void> {
	const tern = findTern();
	if (tern.kind === "not_installed") throw new Error("tern is not on PATH");
	const root = unwrap(await tern.cli.dir());
	if (existsSync(join(root, `${ID}.path`))) return;
	if (unwrap(await pluginCopyMatches(BUNDLE_DIR, join(root, ID)))) return;
	unwrap(await tern.cli.install(BUNDLE_DIR));
}

let installation: Promise<void> | undefined;
export function installTernPlugin(): Promise<void> {
	installation ??= install();
	return installation;
}
