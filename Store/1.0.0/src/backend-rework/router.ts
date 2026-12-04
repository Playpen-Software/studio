import { Database } from 'bun:sqlite';
import path from 'node:path';

import { createSchema, createAPI, type StandaloneDatabaseAPI } from './database-drivers/standalone-driver';
import type { StoreRPC } from './types';

type Requests = StoreRPC['bun']['requests'];

let db: Database;
let localDb: StandaloneDatabaseAPI;

export function initDatabase(dataPath: string) {
    const dbPath = path.join(dataPath, 'standalone.sqlite');
    console.log(`Standalone database path: ${dbPath}`);
    db = new Database(dbPath);
    createSchema(db);
    localDb = createAPI(db);
}

export async function route<K extends keyof Requests>(
    task: K,
    params: Requests[K]['params']
): Promise<Requests[K]['response']> {
    // For when remote mode is added:
    // if (activeMode === 'remote') {
    //
    // }

    switch (task) {
        case 'createSpace': {
            const p = params as Requests['createSpace']['params'];
            return localDb.createSpace(p.name, p.iconBase64) as Requests[K]['response'];
        }
        case 'updateSpace': {
            const p = params as Requests['updateSpace']['params'];
            return localDb.updateSpace(p.id, p.updates) as Requests[K]['response'];
        }
        case 'getSpace': {
            const p = params as Requests['getSpace']['params'];
            return localDb.getSpace(p.id) as Requests[K]['response'];
        }
        case 'listSpaces': {
            const p = params as Requests['listSpaces']['params'];
            return localDb.listSpaces(p.min, p.max, {
                ignoreAttributes: p.ignoreAttributes,
                sortBy: p.sortBy,
            }) as Requests[K]['response'];
        }
        case 'deleteSpace': {
            const p = params as Requests['deleteSpace']['params'];
            return localDb.deleteSpace(p.id) as Requests[K]['response'];
        }
        default:
        throw new Error(`Unknown database task: ${String(task)}`);
    }
}