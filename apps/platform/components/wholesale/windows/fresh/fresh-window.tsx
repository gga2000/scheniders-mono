"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleFresh, useWholesaleGoods, useWholesaleHome } from "@/hooks/use-wholesale";
import { LoadState } from "../../load-state";
import { Frame } from "../frame";
import { WindowWaiting } from "../pick-shop";
import { FreshPick } from "./fresh-pick";
import { FreshSend } from "./fresh-send";

/** New goods arrived: he picks them, and each shop that buys that kind gets a message with its own prices. */
export function FreshWindow({ onClose }: { onClose: () => void }) {
    const { t } = useLanguage();
    const goods = useWholesaleGoods();
    const home = useWholesaleHome();
    const read = useWholesaleFresh([]);
    const [shown, setShown] = useState<"pick" | "send" | null>(null);
    if (!goods.data || !home.data || !read.data) {
        const late = !goods.data ? goods : !home.data ? home : read;
        return <Frame title={t("wholesale.fresh.title")} icon={PackagePlus} size="l" onClose={onClose}><LoadState read={{ ...late, data: undefined }} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
    }
    const { last } = read.data;
    // Messages that still wait are finished first.
    const view = shown ?? (last?.shops.some((shop) => !shop.sent_on) ? "send" : "pick");
    if (view === "send" && last) return <FreshSend key={last.id} last={last} goods={goods.data} home={home.data} onOther={() => setShown("pick")} onClose={onClose} />;
    return <FreshPick goods={goods.data} home={home.data} last={last} onReady={() => setShown("send")} onClose={onClose} />;
}
