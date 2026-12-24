import type { Category, CategoryAttribute, Space } from "./types"

import * as sqlite from "bun:sqlite";
import schemaSql from "./database-schema.sql" with { type: "text" };
import path from "node:path";

export type StandaloneAPI = {
    createSpace(name: string, iconBase64?: string): Space,
    getSpace(id: number | bigint): Space,
    updateSpace(id: number | bigint, updates: { name: string, iconBase64?: string }): Space | undefined,
    deleteSpace(id: number | bigint): boolean
}

// Data helper functions

function getChangedKeys<T extends object, U extends Partial<T>>(
    oldObj: T,
    newObj: U
): (keyof U)[] {
    return (Object.keys(newObj) as (keyof U)[]).filter((key) => {
        const newVal = newObj[key];

        if (newVal === undefined) return false;

        return !(key in oldObj) || oldObj[key as unknown as keyof T] !== newVal;
    });
}

function assertValidId(id: unknown, fnName: string): asserts id is number | bigint {
    if (
        (typeof id !== 'bigint' && typeof id !== 'number') ||
        (typeof id === 'number' && (!Number.isInteger(id) || id <= 0))
    ) {
        throw new Error(`${fnName}: ID must be a positive integer or BigInt`);
    }
}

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

    // ================================================
    // Spaces (create, get, update, delete)
    // ================================================

    // Yes, I just used that comment style. Sue me.

    function createSpace(name: string, iconBase64?: string): Space {
        if (typeof name !== 'string' || !name.trim()) {
            throw new Error('createSpace: A non-empty string name is required');
        }
        if (iconBase64 && typeof iconBase64 !== 'string') {
            throw new Error('createSpace: iconBase64 was passed but was not a string');
        }

        const sanitizedIconBase64 = iconBase64 || "";
        const stmt = db.prepare('INSERT INTO spaces (name, iconBase64) VALUES (?, ?) RETURNING *');
        return stmt.get(name.trim(), sanitizedIconBase64) as Space;
    }

    function getSpace(id: number | bigint): Space {
        assertValidId(id, 'getSpace');

        const stmt = db.prepare('SELECT * FROM spaces WHERE id = ?');
        return stmt.get(id) as Space;
    }

    function updateSpace(
        id: number | bigint,
        updates: { name?: string; iconBase64?: string }
    ): Space | undefined {
        assertValidId(id, 'updateSpace');

        if (!updates || typeof updates !== 'object') {
            throw new Error('updateSpace: updates must be an object');
        }
        if (updates.name !== undefined && (typeof updates.name !== 'string' || !updates.name.trim())) {
            throw new Error('updateSpace: name was passed to updates but was not a non-empty string');
        }
        if (updates.iconBase64 && (typeof updates.iconBase64 !== 'string' || !updates.iconBase64.trim())) {
            throw new Error('updateSpace: iconBase64 was passed to updates but was not a string');
        }

        const oldSpaceStmt = db.prepare('SELECT * FROM spaces WHERE id = ?');
        const oldSpace = oldSpaceStmt.get(id) as Space | null;
        if (oldSpace == null) return undefined;

        const changedKeys = getChangedKeys(oldSpace, updates);
        if (changedKeys.length === 0) return oldSpace;

        const setClauses = changedKeys.map((key) => `${String(key)} = ?`);
        const values: (string | number | bigint)[] = changedKeys.map((key) => updates[key]!);

        setClauses.push("updatedDate = ?");
        values.push(getSqliteTimestamp());

        return db.prepare(`UPDATE spaces SET ${setClauses.join(", ")} WHERE id = ? RETURNING *`).get(...values, id) as Space;
    }

    function deleteSpace(id: number | bigint): boolean {
        assertValidId(id, 'deleteSpace');

        const stmt = db.prepare('DELETE FROM spaces WHERE id = ?');
        return stmt.run().changes > 0;
    }

    // ================================================
    // Categories (create, get, update, delete)
    // ================================================

    const createCategory = db.transaction(
        (
            name: string,
            parentSpace: number | bigint,
            attributes: CategoryAttribute[] = []
        ): Category => {

        }
    );

    return {
        createSpace,
        getSpace,
        updateSpace,
        deleteSpace
    }
}