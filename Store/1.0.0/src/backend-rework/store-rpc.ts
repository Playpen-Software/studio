import { BrowserView } from "electrobun";
import { type StoreRPC } from "./types";

export const storeRPC = BrowserView.defineRPC<StoreRPC>({
    maxRequestTime: 20000,
    handlers: {
        requests: {

        },
        messages: {

        }
    }
});