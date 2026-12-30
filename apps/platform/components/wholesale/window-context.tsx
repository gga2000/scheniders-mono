"use client";

import { createContext, useContext } from "react";
import type { Move } from "@/lib/wholesale/schemas";

/** A payment to put right: enough of it to name it and to say which version was looked at. */
export type WrongPayment = Pick<Move, "id" | "rev" | "amount" | "method" | "day">;

/** The one window that is open over the wholesale pages. `fresh`: it was just saved or changed, and is shown so it can be sent. */
export type WholesaleWindow =
    | { kind: "shop"; shopId?: string }
    | { kind: "list"; shopId?: string; editId?: string; likeLast?: boolean }
    | { kind: "pay"; shopId?: string }
    | { kind: "paper"; moveId: string; fresh?: "new" | "changed" }
    | { kind: "fix"; shopId: string; move: WrongPayment }
    | { kind: "back"; shopId: string }
    | { kind: "statement"; shopId: string }
    | { kind: "message"; shopId: string; about: "ask" | "greet" }
    | { kind: "promise"; shopId: string };

export interface WindowControl {
    open: (window: WholesaleWindow) => void;
    close: () => void;
    /** May this person write lists, payments and prices? Without it the pages only show. */
    mayWrite: boolean;
}

export const WindowContext = createContext<WindowControl | null>(null);

export function useWholesaleWindow(): WindowControl {
    const control = useContext(WindowContext);
    if (!control) throw new Error("useWholesaleWindow needs the wholesale layout around it");
    return control;
}
