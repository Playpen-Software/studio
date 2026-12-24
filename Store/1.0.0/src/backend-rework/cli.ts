import repl from "node:repl";
import { routeAPI } from "./router";

let replServer: repl.REPLServer | undefined;
let switchingToGui = false;

export function closeReplServer() {
    if (replServer) {
        switchingToGui = true;
        replServer.close();
        replServer = undefined;
    }
}

function exposeToRepl(name: string, value: unknown) {
    if (replServer) {
        replServer.context[name] = value;
    }
}

export type StoreCLICallbacks = {
    launchStoreGUI: () => Promise<void>;
    shutdownStore: (code?: number) => void;
};

export async function launchStoreCLI(callbacks: StoreCLICallbacks) {
    console.log("Launching store CLI");
    switchingToGui = false;
    replServer = repl.start("$ ");

    replServer.on("exit", () => {
        if (!switchingToGui) {
            callbacks.shutdownStore(0);
        }
    });

    exposeToRepl("routeAPI", routeAPI);
    exposeToRepl("switchGui", callbacks.launchStoreGUI);
    exposeToRepl("exit", () => callbacks.shutdownStore(0));

    // So you can call switchGui() asynchronously in the REPL session
    exposeToRepl("switchGui", callbacks.launchStoreGUI);
    exposeToRepl("exit", () => callbacks.shutdownStore(0));
}