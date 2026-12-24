import { useSyncExternalStore } from "react";
import { connectionState, subscribeConnection, type ConnectionState } from "@/lib/connection";

/** Whether the server can be reached, as lib/connection last saw it. */
export function useConnection(): ConnectionState {
    return useSyncExternalStore(subscribeConnection, connectionState, () => "online");
}
