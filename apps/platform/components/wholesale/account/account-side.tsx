"use client";

import { HandCoins, Handshake, Repeat, Send, ShoppingBag, Tag, TrendingDown } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleGoods } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { balanceOf, favourites, lastList } from "@/lib/wholesale/account-view";
import { shortDay } from "@/lib/wholesale/days";
import { goodKey, goodShort } from "@/lib/wholesale/goods";
import { WORTH_STEPS } from "@/lib/wholesale/plan-view";
import type { Account } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { GoodPieces } from "../good-pieces";
import { FILL_BUTTON, GREEN_WORDS, NOTE, RED_WORDS } from "../look";
import { SideCard } from "../side-card";
import { useWholesaleWindow } from "../window-context";
import { LinkCard } from "./link-card";

export function AccountSide({ account }: { account: Account }) {
    return (
        <aside className="grid gap-4 md:max-xl:grid-cols-3">
            <OfferSteps account={account} />
            <LastAgreed account={account} />
            <LinkCard account={account} />
            <OnTrial account={account} />
            <Usual account={account} />
            <Prices account={account} />
        </aside>
    );
}

/** A debt too big to pay at once can come down a little every week. */
function OfferSteps({ account: { shop, plan, moves } }: { account: Account }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    if (!mayWrite || shop.archived || (plan && plan.still > 0) || balanceOf({ moves }) < WORTH_STEPS) return null;
    return (
        <SideCard title={t("wholesale.plan.offer")} icon={TrendingDown}>
            <p className="text-[15px] font-medium leading-relaxed text-muted-foreground">{t("wholesale.plan.offerWhat")}</p>
            <button type="button" onClick={() => open({ kind: "plan", shopId: shop.id })} className={FILL_BUTTON}>{t("wholesale.plan.split")}</button>
        </SideCard>
    );
}

/** The last time both sides said the same number. */
function LastAgreed({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { settled_on: day, settled_balance: balance, moves_after_settled: after, settled_by: by, differs_on: differs, id, name } = account.shop;
    return (
        <SideCard title={t("wholesale.agreed.title")} icon={Handshake}>
            {differs && <p className={cn("text-[15px] font-bold leading-relaxed [unicode-bidi:plaintext]", RED_WORDS)}>{t("wholesale.agreed.differs", { name, day: shortDay(differs) })}</p>}
            {!differs && by === "shop" && day === account.today && <p className={cn("text-[15px] font-bold leading-relaxed [unicode-bidi:plaintext]", GREEN_WORDS)}>{t("wholesale.agreed.shopToday", { name })}</p>}
            <p className="text-[15px] font-medium leading-relaxed text-muted-foreground">
                {!day ? t("wholesale.agreed.never") : [balance && balance < 0 ? t("wholesale.agreed.onHis", { amount: formatCount(-balance), day: shortDay(day) }) : balance ? t("wholesale.agreed.on", { amount: formatCount(balance), day: shortDay(day) }) : t("wholesale.agreed.clean", { day: shortDay(day) }), after ? t("wholesale.agreed.since", { count: after }) : ""].filter(Boolean).join(" ")}
            </p>
            <button type="button" onClick={() => open({ kind: "statement", shopId: id })} className={FILL_BUTTON}><Send className="size-4" aria-hidden="true" />{t("wholesale.agreed.send")}</button>
        </SideCard>
    );
}

/** What stands in the shop and is still the merchant's. */
function OnTrial({ account }: { account: Account }) {
    const { t } = useLanguage();
    if (!account.trial.length) return null;
    return (
        <SideCard title={t("wholesale.trial.with")} icon={HandCoins}>
            <GoodPieces goods={account.trial.map((good) => ({ ...good, key: good.item_ref }))} />
            <p className="text-[15px] font-medium text-muted-foreground">{t("wholesale.trial.rule")}</p>
        </SideCard>
    );
}

function Usual({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const taken = favourites(account);
    if (!taken.length) return null;
    return (
        <SideCard title={t("wholesale.usual.title")} icon={ShoppingBag}>
            <GoodPieces goods={taken} />
            {mayWrite && !account.shop.archived && lastList(account) && <button type="button" onClick={() => open({ kind: "list", shopId: account.shop.id, likeLast: true })} className={FILL_BUTTON}><Repeat className="size-4" aria-hidden="true" />{t("wholesale.usual.again")}</button>}
        </SideCard>
    );
}

/** Which price it gets, and the ones agreed with it alone. */
function Prices({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const { setLevel, busy } = useWholesaleMoves();
    const goods = useWholesaleGoods().data;
    const { shop, specials } = account;
    const big = shop.level === "big";
    return (
        <SideCard title={t("wholesale.prices.title")} icon={Tag}>
            <p className="text-[15px] font-medium text-muted-foreground">{big ? t("wholesale.prices.big", { off: formatCount(goods?.settings.big_off ?? 0) }) : t("wholesale.prices.small")}</p>
            {specials.length > 0 && goods && (
                <ul className="flex flex-wrap gap-1.5">
                    {specials.map((special) => {
                        const good = goods.items.find((g) => goodKey(g) === goodKey(special));
                        return good && <li key={goodKey(special)} className={cn(NOTE, "rounded-full px-3 py-1 text-sm font-bold")}>{goodShort(good)} <Amount value={special.price} /></li>;
                    })}
                </ul>
            )}
            {mayWrite && <button type="button" disabled={busy} onClick={() => void setLevel(shop)} className={FILL_BUTTON}>{big ? t("wholesale.prices.makeSmall") : t("wholesale.prices.makeBig")}</button>}
        </SideCard>
    );
}
