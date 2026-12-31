"use client";

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleAccount, useWholesaleGoods } from "@/hooks/use-wholesale";
import { useWholesaleDrafts } from "@/hooks/use-wholesale-drafts";
import type { Ask } from "@/lib/wholesale/schemas";
import { LoadState } from "../../load-state";
import { Frame } from "../frame";
import { PickShop, WindowWaiting } from "../pick-shop";
import { ListEditor } from "./list-editor";

interface ListWindowProps {
    shopId?: string;
    /** A saved list to change. */
    editId?: string;
    /** A list the shop sent from its link, to look over before it is accepted. */
    asked?: Ask;
    /** Starts with what the shop took last time. */
    likeLast?: boolean;
    onClose: () => void;
}

/** The list: goods by the dozen on one side, the shop's account on the other. */
export function ListWindow({ shopId, editId, asked, likeLast, onClose }: ListWindowProps) {
    const { t } = useLanguage();
    const { dropDraft } = useWholesaleDrafts();
    const [shop, setShop] = useState(shopId ?? null);
    /** Goods already chosen, when the shop is changed half way. */
    const [carried, setCarried] = useState<{ from: string; qty: Record<string, number> } | null>(null);
    const account = useWholesaleAccount(shop);
    const goods = useWholesaleGoods();
    const title = editId ? t("wholesale.write.edit") : asked ? t("wholesale.sent.window") : t("wholesale.list.new");

    if (!shop) {
        const pick = (id: string) => {
            if (carried && carried.from !== id) dropDraft(carried.from);
            else setCarried(null);
            setShop(id);
        };
        return <PickShop title={title} icon={ClipboardList} question={t("wholesale.write.who")} onPick={(s) => pick(s.id)} onClose={onClose} />;
    }
    if (!account.data || !goods.data) {
        return <Frame title={title} icon={ClipboardList} size="l" onClose={onClose}><LoadState read={account.data ? goods : account} waiting={<WindowWaiting />}>{() => <WindowWaiting />}</LoadState></Frame>;
    }
    return (
        <ListEditor
            key={shop} account={account.data} goods={goods.data} editId={editId} asked={asked} likeLast={likeLast && !carried} carried={carried?.qty}
            onChangeShop={(qty) => { setCarried({ from: shop, qty }); setShop(null); }} onClose={onClose}
        />
    );
}
