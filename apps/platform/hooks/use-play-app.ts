"use client";

import { useSyncExternalStore } from "react";
import { inPlayApp, subscribePlayApp } from "@/lib/android-app-client";

/**
 * True inside the copy of the Fermi Android app that Google Play installed:
 * plan and wallet show as status only, with nothing that pays, tops up or buys
 * (lib/android-app-client.ts, inPlayApp). False while the server renders.
 */
export function usePlayApp(): boolean {
    return useSyncExternalStore(subscribePlayApp, inPlayApp, playAppOnServer);
}

const playAppOnServer = (): boolean => false;
