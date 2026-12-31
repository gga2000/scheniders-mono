"use client";

import { useMemo, useState } from "react";
import { useWholesaleDrafts } from "@/hooks/use-wholesale-drafts";
import { balanceOf, lastList } from "@/lib/wholesale/account-view";
import { usualCarrier } from "@/lib/wholesale/asks";
import { daysAgo } from "@/lib/wholesale/days";
import { goodKey } from "@/lib/wholesale/goods";
import { draftOfAsk, draftOfMove, emptyDraft, fitShelf, goodsWithHeld, likeLastTime, sameGoods, viewList, type ListDraft, type ListFor, type Missing } from "@/lib/wholesale/list-draft";
import type { Account, Ask, Goods, Move } from "@/lib/wholesale/schemas";

/** What the line over the goods says: how the list began, what is missing, and what it was before. */
export interface ListNote {
    about: "resumed" | "like" | "cleared" | "heard" | null;
    missing: Missing[];
    before: ListDraft | null;
}
const NO_NOTE: ListNote = { about: null, missing: [], before: null };
const isEmpty = (draft: ListDraft) => Object.keys(draft.qty).length === 0;

interface Start {
    account: Account;
    goods: Goods;
    editId?: string;
    /** A list the shop sent from its link: it starts as that list. */
    asked?: Ask;
    likeLast?: boolean;
    carried?: Record<string, number>;
}

/** The list being written. A new one is kept on this device after every change, so nothing typed is lost. */
export function useListDraft({ account, goods, editId, asked, likeLast, carried }: Start) {
    const { shop, moves, specials } = account;
    const { drafts, keepDraft, dropDraft } = useWholesaleDrafts();
    const editing: Move | null = moves.find((m) => m.id === editId) ?? null;
    const last = lastList(account);

    const on = useMemo((): ListFor => {
        const held: Record<string, number> = {};
        for (const line of editing?.lines ?? []) held[goodKey(line)] = (held[goodKey(line)] ?? 0) + line.qty;
        return { goods: goodsWithHeld(goods.items, editing?.lines ?? []), settings: goods.settings, level: shop.level, specials, held };
    }, [editing, goods, shop.level, specials]);

    const clean = () => emptyDraft(last?.carrier ?? usualCarrier(shop.city));
    const [{ draft, note }, setWriting] = useState((): { draft: ListDraft; note: ListNote } => {
        if (editing) return { draft: draftOfMove(editing, editing.due_on ? daysAgo(editing.due_on, editing.day) : 0), note: NO_NOTE };
        if (asked) {
            const { draft: filled, missing } = fitShelf(draftOfAsk(clean(), asked), on, asked.lines);
            return { draft: filled, note: { ...NO_NOTE, missing } };
        }
        const saved = drafts[shop.id]?.draft ?? null;
        if (carried) return { draft: fitShelf(sameGoods(clean(), carried), on).draft, note: { ...NO_NOTE, before: saved, about: saved ? "like" : null } };
        if (likeLast && last) {
            const { draft: filled, missing } = fitShelf(likeLastTime(clean(), last), on, last.lines);
            return { draft: filled, note: { about: "like", missing, before: saved } };
        }
        if (!saved) return { draft: clean(), note: NO_NOTE };
        const { draft: resumed, missing } = fitShelf(saved, on);
        return { draft: resumed, note: { about: "resumed", missing, before: null } };
    });
    const view = useMemo(() => viewList(draft, on), [draft, on]);

    const write = (next: ListDraft, nextNote: ListNote = note) => {
        setWriting({ draft: next, note: nextNote });
        // These two are not lost with the window: they are still on the lists page.
        if (editing || asked) return;
        const { pieces, total } = viewList(next, on);
        if (pieces) keepDraft(shop.id, { draft: next, shopName: shop.name, pieces, total });
        else dropDraft(shop.id);
    };

    return {
        draft, view, on, note, editing, last,
        /** What the shop owed before this list. */
        balanceBefore: balanceOf(account) - (editing?.amount ?? 0),
        /** Paid together with the list that is being changed. */
        paidWith: editing ? moves.find((m) => m.paid_with === editing.id && !m.voided)?.amount ?? 0 : 0,
        change: (next: ListDraft) => write(next),
        fillLikeLast: () => {
            if (!last) return;
            const { draft: filled, missing } = fitShelf(likeLastTime(draft, last), on, last.lines);
            write(filled, { about: "like", missing, before: isEmpty(draft) ? null : draft });
        },
        /** The lines of a list that was said, photographed or pasted. */
        fillHeard: (filled: ListDraft) => write(filled, { about: "heard", missing: [], before: draft }),
        startOver: () => write(clean(), { about: "cleared", missing: [], before: draft }),
        goBack: () => { if (note.before) write(fitShelf(note.before, on).draft, NO_NOTE); },
        todaysPrices: () => write({ ...draft, kept: {} }),
        /** It was saved: nothing is left to finish. */
        finished: () => { if (!editing && !asked) dropDraft(shop.id); },
    };
}
