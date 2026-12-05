import type { Database } from 'bun:sqlite';

// Get everything from the schema initialization .sql file as text to run on the database.
import schemaSql from "./standalone-schema.sql" with { type: "text" };
import type { CategoryAttribute, Space, SpaceAttributes, SpaceSortBy } from '../types';

const ALL_SPACE_COLUMNS: readonly (keyof Space)[] = [
    'id',
    'name',
    'iconBase64',
    'creationDate',
];

const SORT_CLAUSES: Record<SpaceSortBy, string> = {
    name: 'ORDER BY name ASC, id ASC',
    id: 'ORDER BY id ASC',
    creationDate: 'ORDER BY creationDate ASC, id ASC',
};

export function createSchema(db: Database): void {
    db.run("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
    db.run(schemaSql);
}

export type StandaloneDatabaseAPI = {
    createSpace(name: string, iconBase64: string): number | bigint;
    updateSpace(id: number | bigint, updates: { name?: string; iconBase64?: string }): boolean;
    getSpace(id: number | bigint): Space | undefined;
    listSpaces(
        min: number,
        max: number,
        options?: { ignoreAttributes?: SpaceAttributes; sortBy?: SpaceSortBy }
    ): Space[];
    deleteSpace(id: number | bigint): boolean;
};

export function createAPI(db: Database): StandaloneDatabaseAPI {

    // Spaces: Create, Update, Get, List, Delete
    const createSpace = (name: string, iconBase64: string): number | bigint => {
        const stmt = db.prepare(`INSERT INTO spaces (name, iconBase64) VALUES (?, ?)`);
        const run = stmt.run(name, iconBase64);
        return run.lastInsertRowid;
    };

    const updateSpace = (
        id: number | bigint,
        updates: { name?: string; iconBase64?: string } = {}
    ): boolean => {
        const setClauses: string[] = [];
        const values: (string | number | bigint)[] = [];

        if (updates.name !== undefined) {
            setClauses.push("name = ?");
            values.push(updates.name);
        }

        if (updates.iconBase64 !== undefined) {
            setClauses.push("iconBase64 = ?");
            values.push(updates.iconBase64);
        }

        if (setClauses.length === 0) return false;

        values.push(id);
        const info = db
            .prepare(`UPDATE spaces SET ${setClauses.join(", ")} WHERE id = ?`)
            .run(...values);

        return info.changes > 0;
    };

    const getSpace = (id: number | bigint): Space | undefined => {
        const stmt = db.prepare('SELECT * FROM spaces WHERE id = ?');
        return stmt.get(id) as Space | undefined;
    };

    const listSpaces = (
        min: number,
        max: number,
        options: { ignoreAttributes?: SpaceAttributes; sortBy?: SpaceSortBy } = {}
    ): Space[] => {
        const { ignoreAttributes = [], sortBy = 'name' } = options;

        const ignored = new Set(ignoreAttributes);
        const selectedColumns = ALL_SPACE_COLUMNS.filter((col) => !ignored.has(col));

        // Return empty array if every column was ignored (avoids invalid `SELECT  FROM spaces` SQL)
        if (selectedColumns.length === 0) return [];

        const limit = Math.max(0, max - min + 1);
        const orderBy = SORT_CLAUSES[sortBy] ?? SORT_CLAUSES.name;
        const stmt = db.prepare(`SELECT ${selectedColumns.join(', ')} FROM spaces ${orderBy} LIMIT ? OFFSET ?`);

        return stmt.all(limit, min) as Space[];
    };

    const deleteSpace = (id: number | bigint): boolean => {
        const stmt = db.prepare('DELETE FROM spaces WHERE id = ?');
        return stmt.run(id).changes > 0;
    };

    // Categories
    const createCategory = (
        parentSpace: number | bigint,
        name: string,
        attributes: Array<CategoryAttribute> | [] = [],
        parentCategory?: number | bigint
    ) => {
        const parentCategorySani = parentCategory ? parentCategory : null;
        const stmt = db.prepare('INSERT INTO categories (space, parent_category, name) VALUES (? ? ?)');
        const info = stmt.run(parentSpace, parentCategorySani, name);

        const categoryRowId = info.lastInsertRowid;
        const newCategoryStmt = db.prepare('SELECT * WHERE rowid = ?');
        const newCategory = newCategoryStmt.run(categoryRowId);

        const attributesStmt = db.prepare('INSET INTO categoryAttributes (category, attribute, dataType, isRequired) VALUES (? ? ? ?)');
    };

    return {
        createSpace,
        updateSpace,
        getSpace,
        listSpaces,
        deleteSpace,
    };
}