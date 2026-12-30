"use client";

import { useState } from "react";
import { Check, CircleCheck, MessageCircle, Undo2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleAccount, useWholesaleHome, useWholesalePress } from "@/hooks/use-wholesale";
import { balanceOf } from "@/lib/wholesale/account-view";
import type { WholesaleCalls } from "@/lib/wholesale/calls";
import { PAY_OVER, payOver } from "@/lib/wholesale/list-draft";
import { correctedText, droppedText, whoOf } from "@/lib/wholesale/messages";
import type { Account, Answer, HomeShop } from "@/lib/wholesale/schemas";
import { agoText, type T } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { AmountField } from "../amount-field";
import { CARD, DISPLAY, FIELD, FILL_BUTTON, LINK_BUTTON, MAIN_BUTTON, NOTE, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { methodName } from "../pay-methods";
import { ShopName } from "../shop-name";
import { useTellShop } from "../use-tell-shop";
import type { WrongPayment } from "../window-context";
import { Asked, FootTotal, Frame } from "./frame";
import { ShopRows, WindowShop, WindowWaiting } from "./pick-shop";

type Wrong = "shop" | "amount" | "never";
/** What was done, what the shop should hear about it, and the way back. */
interface Righted {
    words: string;
    message: string;
    undo: (calls: WholesaleCalls) => Promise<Answer>;
}

/** A payment written by mistake: from another shop, with another amount, or never received. */
export function FixWindow({ shopId, move, onClose }: { shopId: string; move: WrongPayment; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId);
    if (read.data) return <Fix account={read.data} move={move} onClose={onClose} />;
    return <Frame title={t("wholesale.fix.title")} icon={Undo2} size="s" onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

function Fix({ account, move, onClose }: { account: Account; move: WrongPayment; onClose: () => void }) {
    const { t } = useLanguage();
    const { press, busy } = useWholesalePress();
    const { shop } = account;
    const [wrong, setWrong] = useState<Wrong>("shop");
    const [payer, setPayer] = useState<HomeShop | null>(null);
    const [amount, setAmount] = useState(0);
    const [asked, setAsked] = useState(false);
    const [righted, setRighted] = useState<Righted | null>(null);
    if (righted) return <Done account={account} righted={righted} onClose={onClose} />;

    const without = balanceOf(account) + move.amount;
    const right = wrong === "amount" ? amount : 0;
    const after = without - right;
    const ready = wrong === "never" || (wrong === "shop" ? !!payer : amount > 0 && amount !== move.amount);

    const save = async (sure: boolean) => {
        if (!ready) return;
        if (wrong === "amount" && !sure && payOver(amount, without) >= PAY_OVER) return setAsked(true);
        const who = whoOf(shop);
        if (wrong === "amount") {
            const done = await press((calls) => calls.correctPayment(move, amount));
            if (done) setRighted({ words: t("wholesale.fix.corrected", { amount: formatCount(amount) }), message: correctedText(who, amount, move.amount, after), undo: (calls) => calls.correctPayment({ id: move.id, rev: done.rev ?? move.rev + 1 }, move.amount) });
            return;
        }
        const message = droppedText(who, move.amount, without);
        if (wrong === "never") {
            if (await press((calls) => calls.cross(move.id, true))) setRighted({ words: t("wholesale.did.payOut", { amount: formatCount(move.amount) }), message, undo: (calls) => calls.cross(move.id, false) });
            return;
        }
        if (!payer) return;
        const newId = crypto.randomUUID();
        if (await press((calls) => calls.movePayment(move, newId, payer.id))) setRighted({ words: t("wholesale.fix.moved", { amount: formatCount(move.amount), name: payer.name }), message, undo: (calls) => calls.unmovePayment(newId) });
    };

    const kinds: [Wrong, string, string][] = [["shop", t("wholesale.fix.otherShop"), t("wholesale.fix.otherShopSub")], ["amount", t("wholesale.fix.amount"), t("wholesale.fix.amountSub")], ["never", t("wholesale.fix.never"), t("wholesale.fix.neverSub")]];
    const says = wrong === "shop" ? (payer ? t("wholesale.fix.moves") : t("wholesale.fix.pickShop")) : wrong === "amount" && !amount ? t("wholesale.fix.writeAmount") : after < 0 ? t("wholesale.fix.becomesHis", { name: shop.name }) : t("wholesale.fix.becomes", { name: shop.name });
    const number = wrong === "shop" ? (payer ? move.amount : null) : wrong === "amount" && !amount ? null : Math.abs(after);
    return (
        <Frame
            title={t("wholesale.fix.title")} icon={Undo2} size="s" onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={asked
                ? <Asked question={t("wholesale.pay.over", { over: formatCount(payOver(amount, without)) })} yes={t("wholesale.yesRight")} back={t("wholesale.pay.fixAmount")} busy={busy} onYes={() => void save(true)} onBack={() => { setAsked(false); document.getElementById("wholesale-fix")?.focus(); }} />
                : (
                    <>
                        <FootTotal words={says}>{number !== null && <Amount value={number} />}</FootTotal>
                        <button type="button" disabled={!ready || busy} onClick={() => void save(false)} className={cn(SAVE_BUTTON, "max-md:w-full")}><Check className="size-5" aria-hidden="true" />{wrong === "shop" ? t("wholesale.fix.doMove") : wrong === "amount" ? t("wholesale.pay.fixAmount") : t("wholesale.fix.doDrop")}</button>
                    </>
                )}
        >
            <div className="grid gap-5">
                <p className="flex flex-wrap items-baseline gap-x-3">
                    <Amount value={move.amount} className={cn("text-[40px] font-bold leading-tight text-foreground", DISPLAY)} />
                    <span className="text-[15px] font-medium text-muted-foreground">{[methodName(t, move.method), agoText(t, account.today, move.day)].join(t("wholesale.comma"))}</span>
                </p>
                <div role="group" aria-label={t("wholesale.fix.title")} className="grid grid-cols-3 gap-2 max-md:grid-cols-1">
                    {kinds.map(([kind, title, sub]) => (
                        <button key={kind} type="button" aria-pressed={wrong === kind} onClick={() => { setWrong(kind); setAsked(false); }} className="rounded-[16px] border border-(--card-border) bg-white px-4 py-3 text-left text-foreground aria-pressed:border-transparent aria-pressed:bg-foreground aria-pressed:text-(--background) dark:bg-white/[0.05] dark:aria-pressed:bg-foreground">
                            <b className="block text-base">{title}</b><span className="text-sm font-medium opacity-75">{sub}</span>
                        </button>
                    ))}
                </div>
                {wrong === "amount" && (
                    <label className="grid gap-2">
                        <span className={cn("text-lg font-bold text-foreground", DISPLAY)}>{t("wholesale.fix.rightAmount")}</span>
                        <AmountField id="wholesale-fix" autoFocus value={amount} placeholder="0" onAmount={(n) => { setAmount(n); setAsked(false); }} className={cn(FIELD, "min-h-14 text-2xl font-bold", DISPLAY)} />
                    </label>
                )}
                {wrong === "shop" && !payer && <div><ShopRows except={shop.id} placeholder={t("wholesale.fix.whoPaid")} onPick={setPayer} /></div>}
                {wrong === "shop" && payer && (
                    <>
                        <BothAccounts rows={[{ name: shop.name, now: balanceOf(account), after: without }, { name: payer.name, now: payer.balance, after: payer.balance - move.amount }]} />
                        <button type="button" onClick={() => setPayer(null)} className={LINK_BUTTON}>{t("wholesale.fix.another")}</button>
                        {payer.balance < move.amount && <p className={cn(NOTE, "rounded-[14px] px-4 py-3 text-[15px] font-semibold")}>{t("wholesale.fix.moreThanOwed", { name: payer.name })}</p>}
                    </>
                )}
            </div>
        </Frame>
    );
}

function stands(t: T, balance: number) {
    return balance === 0 ? t("wholesale.clean") : <><Amount value={Math.abs(balance)} />{balance < 0 && ` ${t("wholesale.hisWithYou")}`}</>;
}

/** Each shop's account now, and as it will be. */
function BothAccounts({ rows }: { rows: { name: string; now: number; after: number }[] }) {
    const { t } = useLanguage();
    return (
        <table className={cn(CARD, "w-full border-separate border-spacing-0 text-left text-foreground [&_:is(td,th)]:px-4 [&_:is(td,th)]:py-2.5 [&_:is(td,th)+:is(td,th)]:text-right rtl:[&_:is(td,th)+:is(td,th)]:text-left")}>
            <thead className="text-sm text-muted-foreground"><tr><th className="font-semibold">{t("wholesale.fix.owes")}</th><th className="font-semibold">{t("wholesale.fix.now")}</th><th className="font-semibold">{t("wholesale.fix.after")}</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.name}><td><ShopName name={row.name} /></td><td className="font-medium text-muted-foreground">{stands(t, row.now)}</td><td className="text-lg font-bold">{stands(t, row.after)}</td></tr>)}</tbody>
        </table>
    );
}

/** Put right: what became of it, the shop told, or all of it taken back. */
function Done({ account, righted, onClose }: { account: Account; righted: Righted; onClose: () => void }) {
    const { t } = useLanguage();
    const tell = useTellShop();
    const { press, busy } = useWholesalePress();
    const home = useWholesaleHome().data;
    const { shop } = account;
    const balance = home?.shops.find((s) => s.id === shop.id)?.balance ?? balanceOf(account);
    return (
        <Frame
            title={t("wholesale.fix.done")} icon={CircleCheck} size="s" onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={(
                <>
                    <button type="button" disabled={busy} onClick={async () => { if (await press(righted.undo)) onClose(); }} className={cn(FILL_BUTTON, "min-h-14 px-5")}><Undo2 className="size-4" aria-hidden="true" />{t("wholesale.fix.undo")}</button>
                    <button type="button" onClick={onClose} className={cn(MAIN_BUTTON, "ms-auto min-h-14 px-8 text-base")}>{t("wholesale.ok")}</button>
                </>
            )}
        >
            <div className="grid gap-4">
                <p className={cn("text-2xl font-bold leading-snug text-foreground", DISPLAY)}>{righted.words}</p>
                <p className="text-lg font-semibold text-muted-foreground">{t("wholesale.fix.standsAt", { name: shop.name })} <span className="text-foreground">{stands(t, balance)}</span></p>
                <div className={cn(CARD, "grid gap-3 px-4 py-4")}>
                    <p dir="auto" className="text-[15px] font-medium leading-relaxed text-foreground">{righted.message}</p>
                    <button type="button" onClick={() => tell(shop, righted.message)} className={cn(SAVE_BUTTON, "justify-self-start")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.lists.tell")}</button>
                </div>
            </div>
        </Frame>
    );
}
