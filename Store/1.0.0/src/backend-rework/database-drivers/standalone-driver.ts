import type { Database } from 'bun:sqlite';

// Get everything from the schema initialization .sql file as text to run on the database.
import schemaSql from "./local-schema.sql" with { type: "text" };

export function createSchema(db: Database): void {
    db.run("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
    db.run(schemaSql);
}

export function createAPI(db: Database) {
    const createSpace = (name: string, iconBase64: string): number | bigint => {
        const stmt = db.prepare(`INSERT INTO spaces (name, icon) VALUES (?, ?)`);
        const run = stmt.run(name, iconBase64);
        return run.lastInsertRowid;
    }

    const updateSpace = (
        id: number | bigint,
        updates: { name?: string; iconBase64?: string | null } = {}
    ): boolean => {
        const setClauses: string[] = [];
        const values: (string | number | bigint | null)[] = [];

        if (updates.name !== undefined) {
            setClauses.push("name = ?");
            values.push(updates.name);
        }

        if (updates.iconBase64 !== undefined) {
            setClauses.push("icon = ?");
            values.push(updates.iconBase64);
        }

        if (setClauses.length === 0) return false;

        values.push(id);
        const info = db
        .prepare(`UPDATE spaces SET ${setClauses.join(", ")} WHERE id = ?`)
        .run(...values);

        return info.changes > 0;
    };

    return {
        createSpace,
        updateSpace
    }
}