"use client";

import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { listOfAsk } from "@/lib/wholesale/asks";
import type { Missing } from "@/lib/wholesale/list-draft";
import type { Ask, Goods } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";

/** The two short answers to a list a shop sent: take it as it is, or say no. Both can be taken back. */
export function useSentList(ask: Ask) {
    const { t } = useLanguage();
    const { press, busy, said } = useWholesaleMoves();

    const missingText = (missing: readonly Missing[]) => missing.map((m) => `${m.name} ${piecesText(t, m.pieces)}`).join(t("wholesale.comma"));

    const accept = async (goods: Goods) => {
        const { lines, draft, missing } = listOfAsk(ask, goods);
        if (!lines.length) return void toast.warning(t("wholesale.sent.nothing"));
        const id = crypto.randomUUID();
        const done = await press((calls) => calls.saveList({ id, shop_id: ask.shop.id, lines, off: 0, note: draft.note.trim(), due_days: draft.dueDays, carrier: draft.carrier, ask_id: ask.id, pay: null }));
        if (!done) return;
        const no = String(done.list_no ?? "");
        said(missing.length ? t("wholesale.sent.didPart", { no, goods: missingText(missing) }) : t("wholesale.sent.did", { no }), () => void takeBack(id));
    };
    const takeBack = async (listId: string) => {
        if (await press((calls) => calls.cross(listId, true))) await press((calls) => calls.answerAsk(ask.id, "wait"));
    };
    const decline = async () => {
        if (await press((calls) => calls.answerAsk(ask.id, "decline"))) said(t("wholesale.sent.declined", { name: ask.shop.name }), () => void press((calls) => calls.answerAsk(ask.id, "wait")));
    };

    return { accept, decline, busy, missingText };
}
