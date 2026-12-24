import { parseArgs } from "node:util";
import Electrobun, { Utils } from "electrobun/bun";
import * as fs from "node:fs";

import { closeReplServer, launchStoreCLI } from "./cli";
import { initRouter } from "./router";

const dataPath = Utils.paths.userData;

function shutdownStore(code = 0) {
	console.log("Shutting down Store");
	closeReplServer();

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

async function launchStoreGUI() {
	const { BrowserView } = await import("electrobun/bun");
	closeReplServer();

	console.log("Launching store GUI");

	// Functionality will be implemented soon
	BrowserView.defineRPC({
		handlers: {
			requests: {},
		},
	});
}

async function initStore() {
	const isCliMode = Boolean(values["store-cli"]);
	fs.mkdirSync(dataPath, { recursive: true });
	initRouter(dataPath);
	await (isCliMode
		? launchStoreCLI({ launchStoreGUI, shutdownStore })
		: launchStoreGUI());
}

initStore();