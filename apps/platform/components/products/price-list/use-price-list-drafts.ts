"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PRICE_LIST_KINDS, type PriceListKind } from "@scheniders/shared";
import { useSavePriceList } from "@/hooks/use-price-lists";
import { draftItems, isLaterSave, isSavedElsewhere, openDraft, type MyPriceLists, type PriceListDraft, type SeenLists } from "@/lib/price-list";
import type { Product } from "@/lib/supabase";

/** Long enough to finish typing a price, short enough that nobody waits for it. */
const SAVE_AFTER_MS = 700;

type Drafts = Record<PriceListKind, PriceListDraft>;

/** `elsewhere`: another device saved the list first, and the page shows that one now. */
export type PriceListSaveState = "rest" | "saving" | "saved" | "failed" | "elsewhere";

/**
 * Both lists while they are being made. A change shows at once and is saved by
 * itself a moment later, or when the page is left; a list nobody touched is
 * saved only when its link is wanted. A list saved from another device takes
 * the place of the one shown here as soon as nothing here waits to be saved.
 */
export function usePriceListDrafts(saved: MyPriceLists, products: readonly Product[], sold: ReadonlyMap<string, number>) {
    const { mutateAsync } = useSavePriceList();
    const [drafts, setDrafts] = useState<Drafts>(() => ({
        retail: openDraft("retail", saved.retail, products, sold),
        wholesale: openDraft("wholesale", saved.wholesale, products, sold),
    }));
    const [state, setState] = useState<PriceListSaveState>("rest");
    const latest = useRef(drafts);
    const seen = useRef<SeenLists>({ retail: saved.retail?.saved_at ?? null, wholesale: saved.wholesale?.saved_at ?? null });
    const unsaved = useRef(new Set<PriceListKind>());
    const timer = useRef<number | undefined>(undefined);

    const save = useCallback(
        async (kind: PriceListKind): Promise<string> => {
            unsaved.current.delete(kind);
            const draft = latest.current[kind];
            setState("saving");
            try {
                const { link_code } = await mutateAsync({ kind, look: draft.look, items: draftItems(kind, draft), seen: seen.current });
                setState(unsaved.current.size > 0 ? "saving" : "saved");
                return link_code;
            } catch (error) {
                if (isSavedElsewhere(error)) {
                    unsaved.current.delete(kind);
                    setState("elsewhere");
                } else {
                    unsaved.current.add(kind);
                    setState("failed");
                }
                throw error;
            }
        },
        [mutateAsync],
    );

    /** Saves what waits. A failure stays on screen with a way to try again. */
    const flush = useCallback(() => {
        window.clearTimeout(timer.current);
        for (const kind of [...unsaved.current]) save(kind).catch((error: unknown) => console.error("[price-list] not saved:", error));
    }, [save]);

    const change = useCallback(
        (kind: PriceListKind, next: (draft: PriceListDraft) => PriceListDraft) => {
            latest.current = { ...latest.current, [kind]: next(latest.current[kind]) };
            setDrafts(latest.current);
            unsaved.current.add(kind);
            setState("saving");
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(flush, SAVE_AFTER_MS);
        },
        [flush],
    );

    useEffect(() => {
        if (state === "saving") return;
        const later = PRICE_LIST_KINDS.filter((kind) => !unsaved.current.has(kind) && isLaterSave(saved[kind], seen.current[kind]));
        if (later.length === 0) return;
        for (const kind of later) {
            seen.current[kind] = saved[kind]?.saved_at ?? null;
            latest.current = { ...latest.current, [kind]: openDraft(kind, saved[kind], products, sold) };
        }
        setDrafts(latest.current);
    }, [saved, state, products, sold]);

    useEffect(() => {
        const onHide = () => {
            if (document.visibilityState === "hidden") flush();
        };
        document.addEventListener("visibilitychange", onHide);
        return () => {
            document.removeEventListener("visibilitychange", onHide);
            flush();
        };
    }, [flush]);

    return { drafts, change, save, flush, state };
}
