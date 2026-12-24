import type { Space } from "./types"

import * as sqlite from "bun:sqlite";
import schemaSql from "./database-schema.sql" with { type: "text" };
import path from "node:path";
import * as fs from "node:fs";
import * as base64db from "./base64db";

export type StandaloneAPI = {
    createSpace(name: string, iconBase64?: string): Space
}

// Data helper functions

function getSqliteTimestamp(date: Date = new Date()): string {
    return date.toISOString().slice(0, 19).replace('T', ' ');
}

function boolToNumber(value: boolean): number {
    return value ? 1 : 0;
}

function numberToBool(value: number): boolean {
    return value ? true : false;
}

// Database creation functions

function createStandaloneDatabase(dataPath: string): sqlite.Database {
    if (!fs.existsSync(dataPath)) fs.mkdirSync(dataPath);
    const dbPath = path.join(dataPath, 'standalone-database.sqlite');
    return new sqlite.Database(dbPath);
}

export function createStandaloneAPI(databasePath: string): StandaloneAPI {
    const db: sqlite.Database = createStandaloneDatabase(databasePath);

    // Initialize the database with the schema
    try {
        db.run(schemaSql);
    } catch (err) {
        const message = err as string;
        throw new Error(`Failed to initialize database with schema. Reason: ${message}`);
    }

    function createSpace(name: string, iconBase64?: string): Space {
        // Apply default missing image if no value is passed to iconBase64
        const sanitizedIconBase64 = iconBase64 ? iconBase64 : base64db.missingImage;
        const statement = db.prepare('INSERT INTO spaces (name, iconBase64) VALUES (?, ?) RETURNING *');
        return statement.get(name, sanitizedIconBase64) as Space;
    }

    return {
        createSpace
    }
}