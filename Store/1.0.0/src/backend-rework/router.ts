import { createStandaloneAPI, type StandaloneAPI } from "./standalone-driver";

export type APIRouterMode = "remote" | "standalone";

let routerMode: APIRouterMode = "standalone";
let standaloneDbAPI: StandaloneAPI;

function messageOnlyError(error: unknown): Error {
    const message = error instanceof Error ? error.message : String(error);
    const formattedError = new Error(message);
    formattedError.stack = message;
    return formattedError;
}

export function initRouter(dataPath: string) {
    standaloneDbAPI = createStandaloneAPI(dataPath);
}

export async function routeAPI<K extends keyof StandaloneAPI>(
    task: K,
    ...args: Parameters<StandaloneAPI[K]>
): Promise<ReturnType<StandaloneAPI[K]>> {
    try {
        if (routerMode === "standalone") {
            return (standaloneDbAPI[task] as (...args: Parameters<StandaloneAPI[K]>) => ReturnType<StandaloneAPI[K]>)(...args);
        }

        return await remoteRequest(task, args);
    } catch (error) {
        throw messageOnlyError(error);
    }
}

export function setRouterMode(mode: APIRouterMode): void {
    if (mode !== "remote" && mode !== "standalone") {
        throw new Error(`Unknown router mode "${mode}". Available modes: "remote", "standalone"`);
    }
    routerMode = mode;
}

export function getRouterMode(): APIRouterMode {
    return routerMode;
}

async function remoteRequest<K extends keyof StandaloneAPI>(
    task: K,
    args: Parameters<StandaloneAPI[K]>
): Promise<ReturnType<StandaloneAPI[K]>> {
    // Example fetch call:
    const response = await fetch(`/api/${task}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ args }),
    });
    return (await response.json()) as ReturnType<StandaloneAPI[K]>;
}