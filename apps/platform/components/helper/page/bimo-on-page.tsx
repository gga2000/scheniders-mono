"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { letBimoOut, type BimoOut } from "@/components/helper/page/bimo-out";
import { sing } from "@/components/helper/page/bimo-voice";
import { OrderNews } from "@/components/helper/page/order-news";
import { useBimoSpeaks } from "@/hooks/use-bimo-speaks";
import { inTransitKeys } from "@/hooks/use-in-transit-orders";
import { useNotificationSettings } from "@/hooks/use-notification-settings";
import { orderKeys, orderSearchKeys } from "@/hooks/use-orders-query";
import { isWithinQuietHours, minutesOfDay } from "@/lib/notification-chime";
import { baghdadDayKey } from "@/lib/order-window";
import { useHelperStore } from "@/store/use-helper-store";
import type { Order } from "@/types/order";

/** Seconds from the panel closing until he comes out: first he lands in his button (bimo-mark.tsx). */
const COMES_AFTER = 1.2;
/** He looks for orders that wait too long this often. */
const LATE_EVERY = 45_000;
/** The merchant is still typing when the next key comes this soon. */
const TYPES_ON = 1_200;
/** He says hello once a day: the day he last did. */
const GREETED = "bimoGreeted";

const his = () => document.querySelector("[data-bimo-home]");

/** True the first time on each day. */
function isFirstToday(): boolean {
    const today = baghdadDayKey();
    const isFirst = localStorage.getItem(GREETED) !== today;
    if (isFirst) localStorage.setItem(GREETED, today);
    return isFirst;
}

/**
 * Bimo on the page around him (bimo-out.ts draws him, lib/helper/bimo/page
 * moves him). He gets his news from the lists of orders the page has already
 * read: he asks the server for nothing. `onStays`: someone put him back into
 * his button.
 */
export function BimoOnPage({ onStays }: { onStays: () => void }) {
    const touchRef = useRef<HTMLDivElement>(null);
    const outRef = useRef<BimoOut | null>(null);
    const onStaysRef = useRef(onStays);
    const { speaks } = useBimoSpeaks();
    const { quietHours } = useNotificationSettings();
    const isHeardRef = useRef<() => boolean>(() => false);
    const queryClient = useQueryClient();
    const isOpen = useHelperStore((s) => s.isOpen);
    const { t } = useLanguage();

    useEffect(() => {
        onStaysRef.current = onStays;
    }, [onStays]);
    useEffect(() => {
        isHeardRef.current = () => speaks && !isWithinQuietHours(minutesOfDay(new Date()), quietHours);
    }, [speaks, quietHours]);

    useEffect(() => {
        const touch = touchRef.current;
        const root = touch?.parentElement;
        if (!touch || !root) return;
        // Made here and not in the markup: a canvas gives its drawing context only once.
        const canvas = document.createElement("canvas");
        canvas.setAttribute("aria-hidden", "true");
        canvas.dataset.bimo = "";
        canvas.className = "pointer-events-none absolute left-0 top-0 z-20 transition-none!";
        touch.before(canvas);
        const { open, setOut } = useHelperStore.getState();
        const out = letBimoOut({ root, canvas, touch, home: his }, { onPress: open, onSay: (...what) => void (isHeardRef.current() && sing(...what)), onHome: () => onStaysRef.current(), onAway: setOut }, { greets: isFirstToday(), after: COMES_AFTER });
        if (!out) {
            canvas.remove();
            return;
        }
        outRef.current = out;

        const start = Date.now();
        const list = () => queryClient.getQueryData<Order[]>(orderKeys.lists());
        const first = list();
        let news = first ? new OrderNews(first, start) : null;
        const stopHearing = queryClient.getQueryCache().subscribe(({ type, query }) => {
            if (type !== "updated" || !holdsOrders(query.queryKey)) return;
            const orders = queryClient.getQueryData<Order[]>(query.queryKey);
            if (!orders) return;
            const isList = query.queryKey.length === orderKeys.lists().length;
            // Until the list is there he knows none of the orders, so none of them is new.
            if (!news) news = isList ? new OrderNews(orders, start) : null;
            else for (const one of news.hears(orders, { now: Date.now(), sincePress: out.sincePress, isList })) out.hears(one);
        });
        const reminder = window.setInterval(() => {
            // Nobody there, nobody to remind.
            if (document.hidden || out.life.isAsleep) return;
            const late = news?.late(list() ?? [], out.shown, Date.now());
            if (late) out.hears(late);
        }, LATE_EVERY);

        const lost = new AbortController();
        const end = () => {
            if (lost.signal.aborted) return;
            lost.abort();
            stopHearing();
            window.clearInterval(reminder);
            outRef.current = null;
            out.end();
            canvas.remove();
        };
        // A graphics card that starts over takes the drawing with it: he is back in his button until the page opens again.
        canvas.addEventListener("webglcontextlost", end, { signal: lost.signal });
        return end;
    }, [queryClient]);

    // He goes to his panel when it opens, and comes back out of his button.
    useEffect(() => {
        if (isOpen) outRef.current?.leaves();
        else outRef.current?.comes(COMES_AFTER);
    }, [isOpen]);

    const { filters, filteredOrders, orderSearch } = useOrdersContext();
    const { active, pending, failure } = orderSearch;
    const foundRef = useRef<number | null>(null);
    useEffect(() => {
        foundRef.current = failure ? null : filteredOrders.length;
    }, [failure, filteredOrders]);
    // He looks along while the merchant searches, and is glad or shrugs once the answer stands.
    useEffect(() => {
        outRef.current?.looksFor(active, null);
        if (!active || pending) return;
        const timer = window.setTimeout(() => outRef.current?.looksFor(false, foundRef.current), TYPES_ON);
        return () => window.clearTimeout(timer);
    }, [active, pending, filters.searchQuery]);

    return <div ref={touchRef} data-bimo aria-hidden="true" title={t("helper.open")} style={{ visibility: "hidden" }} className="absolute left-0 top-0 z-20 h-[52px] w-[46px] cursor-grab touch-none transition-none!" />;
}

/** The lists whose rows are whole orders: the page's own, what a search found, and what is on its way from any day. */
function holdsOrders(key: readonly unknown[]): boolean {
    const isUnder = (parent: readonly unknown[]) => parent.every((part, i) => part === key[i]);
    return (key.length === orderKeys.lists().length && isUnder(orderKeys.lists())) || isUnder(orderSearchKeys.all) || isUnder(inTransitKeys.all);
}
