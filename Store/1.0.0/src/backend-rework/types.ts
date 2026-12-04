import { type RPCSchema } from "electrobun";

// IMPORTANT: These are RETURN types only.
export type Space = {
    id: number | bigint;
    name: string;
    iconBase64: string | null;
    creationDate: string | null;
}

// The following are parameter types.
export type SpaceAttributes = Array<keyof Space>;
export type SpaceSortBy = 'name' | 'id' | 'creationDate';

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