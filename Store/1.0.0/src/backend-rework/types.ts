import { type RPCSchema } from "electrobun";

// IMPORTANT: These are RETURN types only.
export type Space = {
    id: number | bigint;
    name: string;
    iconBase64: string | null;
    creationDate: string | null;
};

export type Category = {
    id: number | bigint;
    space: number | bigint;
    parentCategory: number | bigint;
    name: string;
    creationDate: string | null;
    attributes: CategoryAttribute[];
};

// The following are parameter types.
export type SpaceAttributes = Array<keyof Space>;
export type SpaceSortBy = 'name' | 'id' | 'creationDate';

export type CategoryAttribute = {
    category: number | bigint;
    label: string;
    dataType: 'string' | 'number' | 'boolean' | 'date';
    isRequired: boolean;
};

export type ItemAttribute = {
    item: number | bigint;
    attribute: number | bigint;
    stringValue?: string;
    numberValue?: number | bigint;
    dateValue?: string;
    booleanValue?: boolean;
};

// RPC Schema

export type StoreRPC = {
    bun: RPCSchema<{
        requests: {
            // Space Management
            createSpace: {
                params: {
                    name: string;
                    iconBase64: string;
                };
                response: number | bigint;
            };
            updateSpace: {
                params: {
                    id: number | bigint;
                    updates: {
                        name?: string | undefined;
                        iconBase64?: string | undefined;
                    };
                };
                response: boolean;
            };
            getSpace: {
                params: {
                    id: number | bigint;
                };
                response: Space | undefined;
            };
            listSpaces: {
                params: {
                    min: number;
                    max: number;
                    ignoreAttributes?: SpaceAttributes;
                    sortBy?: SpaceSortBy;
                };
                response: Space[];
            };
            deleteSpace: {
                params: {
                    id: number | bigint;
                };
                response: boolean;
            };
        };
        messages: {

        }
    }>;
    webview: RPCSchema<{
        requests: {};
        messages: {};
    }>;
};