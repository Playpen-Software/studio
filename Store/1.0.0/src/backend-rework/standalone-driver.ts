import type { Category, CategoryAttribute, Space } from "./types"

import * as sqlite from "bun:sqlite";
import schemaSql from "./database-schema.sql" with { type: "text" };
import path from "node:path";

export type StandaloneAPI = {
    createSpace(name: string, iconBase64?: string): Space,
    getSpace(id: number | bigint): Space,
    updateSpace(id: number | bigint, updates: { name: string, iconBase64?: string }): Space | undefined,
    deleteSpace(id: number | bigint): boolean,
    createCategory(name: string, parentCategory: number | bigint | undefined, attributes: CategoryAttribute[]): Category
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
    const db = new sqlite.Database(dbPath);
    db.run("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
    return db;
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

        if (iconBase64 !== undefined && typeof iconBase64 !== 'string') {
            throw new Error('createSpace: iconBase64 was passed but was not a string');
        }

        const sanitizedIconBase64 = iconBase64 ?? "";
        const stmt = db.prepare('INSERT INTO spaces (name, iconBase64) VALUES (?, ?) RETURNING *');
        return stmt.get(name.trim(), sanitizedIconBase64) as Space;
    }

    function getSpace(id: number | bigint): Space {

        if (
            (typeof id !== 'bigint' && typeof id !== 'number') ||
            (typeof id === 'number' && (!Number.isInteger(id) || id <= 0)) ||
            (typeof id === 'bigint' && id <= 0n)
        ) {
            throw new Error(`getSpace: ID must be a positive integer or BigInt`);
        }

        const stmt = db.prepare('SELECT * FROM spaces WHERE id = ?');
        return stmt.get(id) as Space;
    }

    function updateSpace(
        id: number | bigint,
        updates: { name?: string; iconBase64?: string }
    ): Space | undefined {
        if (
            (typeof id !== 'bigint' && typeof id !== 'number') ||
            (typeof id === 'number' && (!Number.isInteger(id) || id <= 0)) ||
            (typeof id === 'bigint' && id <= 0n)
        ) {
            throw new Error(`updateSpace: ID must be a positive integer or BigInt`);
        }

        if (!updates || typeof updates !== 'object') {
            throw new Error('updateSpace: updates must be an object');
        }
        if (updates.name !== undefined && (typeof updates.name !== 'string' || !updates.name.trim())) {
            throw new Error('updateSpace: name was passed to updates but was not a non-empty string');
        }
        if (updates.iconBase64 !== undefined && typeof updates.iconBase64 !== 'string') {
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
        if (
            (typeof id !== 'bigint' && typeof id !== 'number') ||
            (typeof id === 'number' && (!Number.isInteger(id) || id <= 0)) ||
            (typeof id === 'bigint' && id <= 0n)
        ) {
            throw new Error(`deleteSpace: ID must be a positive integer or BigInt`);
        }

        const stmt = db.prepare('DELETE FROM spaces WHERE id = ?');
        return stmt.run(id).changes > 0;
    }

    // ================================================
    // Categories (create, get, update, delete)
    // ================================================

    const createCategory = db.transaction(
        (
            name: string,
            parentCategory: number | bigint | undefined,
            attributes: CategoryAttribute[] = []
        ): Category => {
            if (typeof name !== 'string' || !name.trim()) {
                throw new Error('createCategory: A non-empty string name is required');
            }

            if (
                parentCategory !== undefined && (
                    (typeof parentCategory !== 'bigint' && typeof parentCategory !== 'number') ||
                    (typeof parentCategory === 'number' && (!Number.isInteger(parentCategory) || parentCategory <= 0)) ||
                    (typeof parentCategory === 'bigint' && parentCategory <= 0n)
                )
            ) {
                throw new Error(`createCategory: parentCategory must be a positive integer, BigInt, or undefined`);
            }

            if (!Array.isArray(attributes)) {
                throw new Error('createCategory: attributes must be an array');
            }

            if (parentCategory) {
                const parentCategoryStmt = db.prepare('SELECT * FROM categories WHERE id = ?');
                const parentCategoryExists = parentCategoryStmt.get(parentCategory) !== null;

                if (!parentCategoryExists) {
                    throw new Error(`createCategory: Parent category ${parentCategory} does not exist`);
                }
            }

            const categoryStmt = db.prepare('INSERT INTO categories (name, parentCategory) VALUES (?, ?) RETURNING *');
            const category = categoryStmt.get(name.trim(), parentCategory) as Category;

            const categoryAttributesStmt = db.prepare('INSERT INTO categoryAttributes (category, label, dataType, isRequired) VALUES (?, ?, ?, ?) RETURNING *');
            const attributeReturn: CategoryAttribute[] = [];

            attributes.forEach(function (attribute: CategoryAttribute) {
                try {
                    if (!attribute || typeof attribute !== 'object' || Array.isArray(attribute)) {
                        throw new Error('createCategory: Each attribute must be an object');
                    }

                    // Check that the attribute inputs are the right type and are present
                    if (
                        (typeof attribute.category !== 'bigint' && typeof attribute.category !== 'number') ||
                        (typeof attribute.category === 'number' && (!Number.isInteger(attribute.category) || attribute.category <= 0)) ||
                        (typeof attribute.category === 'bigint' && attribute.category <= 0n)
                    ) {
                        throw new Error(`createCategory: attribute.category must be a positive integer or BigInt. Received: ${attribute.category}`);
                    }

                    if (
                        typeof attribute.dataType !== 'string' ||
                        !['string', 'number', 'boolean', 'date'].includes(attribute.dataType)
                    ) {
                        throw new Error(`createCategory: attribute.dataType must be a string with one of the following values: 'string', 'number', 'boolean', 'date'. Received: ${attribute.dataType}`);
                    }

                    if (typeof attribute.label !== 'string' || !attribute.label.trim()) {
                        throw new Error(`createCategory: attribute.label must be a non-empty string. Received: ${attribute.label}`);
                    }

                    if (typeof attribute.isRequired !== 'boolean') {
                        throw new Error(`createCategory: attribute.isRequired must be a bool. Received: ${attribute.isRequired}`);
                    }

                    const attributeRun = categoryAttributesStmt.get(
                        category.id,
                        attribute.label.trim(),
                        attribute.dataType,
                        boolToNumber(attribute.isRequired)
                    ) as Omit<CategoryAttribute, "isRequired"> & { isRequired: number };

                    attributeReturn.push({
                        ...attributeRun,
                        isRequired: numberToBool(attributeRun.isRequired)
                    });
                } catch (err) {
                    throw new Error(`createCategory: Failed to apply attributes to category: ${err}`);
                }
            });

            return {
                ...category,
                attributes: attributeReturn
            }
        }
    );

    return {
        createSpace,
        getSpace,
        updateSpace,
        deleteSpace,
        createCategory
    }
}