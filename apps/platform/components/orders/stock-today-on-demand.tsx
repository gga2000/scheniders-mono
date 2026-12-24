"use client";

import { LazyPart } from "@/components/layout/lazy-part";

const loadDialog = () => import("./stock-today-dialog").then((m) => m.StockTodayDialog);

/** Today's stock window, downloaded the first time it opens. */
export function StockTodayDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
    return <LazyPart load={loadDialog} when={props.open} props={props} onFail={() => props.onOpenChange(false)} />;
}
