"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useShopLink } from "@/hooks/use-shop-link";
import { useWholesaleAccount, useWholesaleHome, useWholesalePress } from "@/hooks/use-wholesale";
import { daysAgo } from "@/lib/wholesale/days";
import { askText, greetText, stepText, whoOf, withLink } from "@/lib/wholesale/messages";
import { asksOfToday } from "@/lib/wholesale/shops-view";
import type { Home, HomeShop } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { FIELD, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";
import { Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

export type MessageAbout = "ask" | "greet";

/** Words ready to send, his to change. They open in his own WhatsApp; he presses send. */
export function MessageWindow({ shopId, about, onClose }: { shopId: string; about: MessageAbout; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleHome();
    const shop = read.data?.shops.find((s) => s.id === shopId);
    // A shop with an open page gets its address under the words.
    const account = useWholesaleAccount(shop?.link ? shopId : null);
    const link = useShopLink()(account.data?.shop.link_code);
    const ready = !shop?.link || !!link || account.isError || (!!account.data && !account.data.shop.link_code);
    if (read.data && shop && ready) return <Write home={read.data} shop={shop} link={link} about={about} onClose={onClose} />;
    return <Frame title={t("wholesale.message.title")} icon={MessageCircle} size="s" onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => (shop ? <WindowWaiting /> : <p className="py-8 text-center font-medium text-muted-foreground">{t("wholesale.shops.notFound")}</p>)}</LoadState></Frame>;
}

function firstWords(home: Home, shop: HomeShop, about: MessageAbout): string {
    if (about === "greet") return greetText(whoOf(shop), shop.last_list ? daysAgo(home.today, shop.last_list) : 0);
    const ask = asksOfToday(home).find((one) => one.shop.id === shop.id);
    if (ask?.why === "step") return stepText(whoOf(shop), ask.amount, shop.balance);
    return askText(whoOf(shop), shop.balance, ask?.amount ?? shop.balance);
}

function Write({ home, shop, link, about, onClose }: { home: Home; shop: HomeShop; link: string | null; about: MessageAbout; onClose: () => void }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const tell = useTellShop();
    const { press } = useWholesalePress();
    const [words, setWords] = useState(() => withLink(firstWords(home, shop, about), link));
    const send = () => tell(shop, words.trim(), () => {
        if (mayWrite) void press((calls) => calls.markShop(shop.id, about === "ask" ? "reminded" : "greeted"));
        onClose();
    });
    return (
        <Frame
            title={t("wholesale.message.title")} icon={MessageCircle} size="s" onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={<button type="button" disabled={!words.trim()} onClick={send} className={cn(SAVE_BUTTON, "ms-auto max-md:w-full")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.paper.send")}</button>}
        >
            <label htmlFor="wholesale-message" className="text-base font-semibold text-muted-foreground">{t("wholesale.message.ready")}</label>
            <textarea id="wholesale-message" dir="auto" rows={link ? 8 : 5} value={words} onChange={(e) => setWords(e.target.value)} className={cn(FIELD, "mt-2.5 resize-none py-3.5 text-lg leading-relaxed")} />
        </Frame>
    );
}
