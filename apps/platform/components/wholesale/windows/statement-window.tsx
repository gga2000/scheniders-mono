"use client";

import { useRef, useState } from "react";
import { Handshake, MessageCircle, Printer, ReceiptText } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useMerchantName } from "@/hooks/use-merchant-name";
import { useShopLink } from "@/hooks/use-shop-link";
import { toast } from "@/hooks/use-toast";
import { useWholesaleAccount, useWholesalePress } from "@/hooks/use-wholesale";
import { openDebts } from "@/lib/wholesale/account-view";
import { accountText, whoOf, withLink } from "@/lib/wholesale/messages";
import { debtAges } from "@/lib/wholesale/night";
import { PAPER } from "@/lib/wholesale/paper-words";
import { printPaper } from "@/lib/wholesale/print-paper";
import type { Account } from "@/lib/wholesale/schemas";
import { statementOf } from "@/lib/wholesale/statement";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { DISPLAY, FILL_BUTTON, LINE_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { PAPER_CSS } from "../papers/paper.css";
import { StatementSheet } from "../papers/statement-sheet";
import { Segments } from "../segments";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";
import { Frame } from "./frame";
import { PaperRoom } from "./paper-room";
import { WindowShop, WindowWaiting } from "./pick-shop";

const LAST_DAYS = 30;

/** Every move on one paper, for the shop and the merchant to say the same number. */
export function StatementWindow({ shopId, onClose }: { shopId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId);
    return (
        <Frame title={t("wholesale.statement")} icon={ReceiptText} size="l" onClose={onClose} head={read.data && <WindowShop name={read.data.shop.name} />}>
            <LoadState read={read} waiting={<WindowWaiting />}>{(account) => <Statement account={account} />}</LoadState>
        </Frame>
    );
}

function Statement({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const merchant = useMerchantName();
    const tell = useTellShop();
    const { press, busy } = useWholesalePress();
    const [span, setSpan] = useState<"all" | "month">("all");
    const sheet = useRef<HTMLDivElement>(null);
    const { shop, today } = account;
    const link = useShopLink()(shop.link === "open" ? shop.link_code : null);
    const statement = statementOf(account, span === "all" ? null : LAST_DAYS);
    const { balance } = statement;
    const ages = debtAges({ today, debts: openDebts(account).map((m) => ({ shop_id: shop.id, shop: shop.name, day: m.day, owed: m.owed })) });
    const agreed = shop.settled_on === today && shop.settled_balance === balance && !shop.moves_after_settled;

    const agree = async () => {
        if (await press((calls) => calls.markShop(shop.id, "settled"))) toast.success(t("wholesale.statement.agreedSaid"));
    };
    return (
        <PaperRoom paper={<StatementSheet ref={sheet} account={account} statement={statement} merchant={merchant} />}>
            <Segments label={t("wholesale.statement")} options={[["all", t("wholesale.statement.all")], ["month", t("wholesale.statement.month")]]} value={span} onPick={setSpan} />
            {balance > 0 && (
                <div className="py-2">
                    <h3 className={cn("text-lg font-bold text-foreground", DISPLAY)}>{t("wholesale.statement.ages")}</h3>
                    <ul className="mt-1 grid">
                        {([["new", t("wholesale.age.new")], ["month", t("wholesale.age.month")], ["old", t("wholesale.age.old")]] as const).map(([age, words]) => (
                            <li key={age} className="flex min-h-9 items-center justify-between gap-3 text-[15px] font-medium text-muted-foreground">{words}<Amount value={ages[age].owed} className={cn("font-bold", ages[age].owed ? "text-foreground" : "")} /></li>
                        ))}
                    </ul>
                </div>
            )}
            <button type="button" onClick={() => tell(shop, withLink(accountText(whoOf(shop), balance, merchant, today), link))} className={cn(SAVE_BUTTON, "w-full px-4")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.statement.send")}</button>
            <button type="button" onClick={() => { if (sheet.current) printPaper(sheet.current, PAPER_CSS, `${PAPER.statement} ${shop.name}`); }} className={cn(LINE_BUTTON, "min-h-12 w-full")}><Printer className="size-4" aria-hidden="true" />{t("wholesale.statement.print")}</button>
            {mayWrite && <button type="button" disabled={busy || agreed} onClick={() => void agree()} className={cn(FILL_BUTTON, "min-h-12 w-full")}><Handshake className="size-4" aria-hidden="true" />{agreed ? t("wholesale.statement.agreedToday") : t("wholesale.statement.agree")}</button>}
        </PaperRoom>
    );
}
