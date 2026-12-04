import { parseArgs } from "node:util";
import repl from 'node:repl';
import Electrobun, { BrowserWindow } from "electrobun/bun";

function shutdownStore(code = 0) {
	console.log("Shutting down Store");
	replServer?.close();

	// Ask Electrobun's bootstrapper to exit cleanly
	try {
		Electrobun.Utils.quit();
	} catch {}

	if (process.ppid && process.ppid !== Number(Bun.env['ELECTROBUN_LAUNCHER_PID'])) {
		try {
			process.kill(process.ppid);
		} catch {}
	}

	process.exit(code);
}

const forwardedArgs: string[] = JSON.parse(Bun.env['PLAYPEN_LAUNCH_ARGS'] ?? "[]");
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

async function initStore() {
	const isCliMode = Boolean(values["store-cli"]);
	isCliMode ? launchStoreCLI() : launchStoreGUI();
}

let replServer: repl.REPLServer;

function exposeReplFunction(func: Function) {
	replServer.context[func.name] = func;
}

async function launchStoreCLI() {
	console.log("Launching store CLI");
	replServer = repl.start("$ ");

	replServer.on("exit", () => {
		console.log("Shutting down Store");
		shutdownStore();
		process.exit(0);
	});

	exposeReplFunction(launchStoreGUI);
}

async function launchStoreGUI() {
	if (replServer) replServer.close();
	console.log("Launching store GUI");
}

initStore();