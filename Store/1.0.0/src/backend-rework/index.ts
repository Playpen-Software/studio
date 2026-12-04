import { parseArgs } from "node:util";
import repl from "node:repl";
import Electrobun, { Utils } from "electrobun/bun";
import * as fs from "node:fs";

import type { StoreRPC, SpaceSortBy, SpaceAttributes } from "./types";
import { initDatabase, route } from "./router";

let replServer: repl.REPLServer | undefined;
let switchingToGui = false;

const dataPath = Utils.paths.userData;

function shutdownStore(code = 0) {
	console.log("Shutting down Store");
	replServer?.close();

	// Ask Electrobun's bootstrapper to exit cleanly
	try {
		Electrobun.Utils.quit();
	} catch {}

	if (process.ppid && process.ppid !== Number(Bun.env["ELECTROBUN_LAUNCHER_PID"])) {
		try {
			process.kill(process.ppid);
		} catch {}
	}

	process.exit(code);
}

const forwardedArgs: string[] = JSON.parse(Bun.env["PLAYPEN_LAUNCH_ARGS"] ?? "[]");
const effectiveArgs = forwardedArgs.length > 0 ? forwardedArgs : Bun.argv.slice(2);

const { values } = parseArgs({
	args: effectiveArgs,
	options: {
		"store-cli": { type: "boolean" },
		debug: { type: "boolean", short: "d" },
		file: { type: "string", short: "f" },
	},
	allowPositionals: true,
});

function exposeToRepl(name: string, value: unknown) {
	if (replServer) {
		replServer.context[name] = value;
	}
}

const replApi = {
	route,
	createSpace: (name: string, iconBase64: string) => route("createSpace", { name, iconBase64 }),

	updateSpace: (id: number | bigint, updates: { name?: string; iconBase64?: string }) =>
		route("updateSpace", { id, updates }),

	getSpace: (id: number | bigint) => route("getSpace", { id }),

	listSpaces: (
		min: number,
		max: number,
		options?: { ignoreAttributes?: SpaceAttributes; sortBy?: SpaceSortBy }
	) => route('listSpaces', { min, max, ...options }),

	deleteSpace: (id: number | bigint) => route("deleteSpace", { id }),
};

async function launchStoreCLI() {
	console.log("Launching store CLI");
	switchingToGui = false;
	replServer = repl.start("$ ");

	replServer.on("exit", () => {
		if (!switchingToGui) {
			shutdownStore(0);
		}
	});

	for (const [name, fn] of Object.entries(replApi)) {
		exposeToRepl(name, fn);
	}

	// So you can call switchGui() asynchronously in the REPL
	exposeToRepl("switchGui", launchStoreGUI);
	exposeToRepl("exit", () => shutdownStore(0));
}

async function launchStoreGUI() {
	const { BrowserView } = await import("electrobun/bun");
	if (replServer) {
		switchingToGui = true;
		replServer.close();
		replServer = undefined;
	}

	console.log("Launching store GUI");

	// Functionality will be implemented soon
	const rpc = BrowserView.defineRPC<StoreRPC>({
		handlers: {
			requests: {
				createSpace: (params) => route("createSpace", params),
				updateSpace: (params) => route("updateSpace", params),
				getSpace: (params) => route("getSpace", params),
				listSpaces: (params) => route("listSpaces", params),
				deleteSpace: (params) => route("deleteSpace", params),
			},
		},
	});
}

async function initStore() {
	const isCliMode = Boolean(values["store-cli"]);
	fs.mkdirSync(dataPath, { recursive: true });
	initDatabase(dataPath);
	await (isCliMode ? launchStoreCLI() : launchStoreGUI());
}

initStore();