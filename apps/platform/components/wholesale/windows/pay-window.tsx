"use client";

import { useState } from "react";
import { Banknote, Check } from "lucide-react";
import { closeOldestFirst, PRICE_STEP } from "@scheniders/shared/wholesale";
import { HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleAccount, useWholesalePress } from "@/hooks/use-wholesale";
import { accountDays, balanceOf, lateSteps, openDebts } from "@/lib/wholesale/account-view";
import { PAY_OVER, payOver } from "@/lib/wholesale/list-draft";
import { SKY_OF, standingOf } from "@/lib/wholesale/standing";
import type { Account, PayMethod } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { AmountField } from "../amount-field";
import { moveName } from "../account/move-words";
import { CHOICE, DISPLAY, GREEN_WORDS, hillCard, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { payMethods } from "../pay-methods";
import { Segments } from "../segments";
import { useWholesaleWindow } from "../window-context";
import { Asked, Frame } from "./frame";
import { PickShop, WindowShop, WindowWaiting } from "./pick-shop";

/** Money in: how much, what is left after it, and which lists it closes. */
export function PayWindow({ shopId, onClose }: { shopId?: string; onClose: () => void }) {
    const { t } = useLanguage();
    const [shop, setShop] = useState(shopId ?? null);
    const read = useWholesaleAccount(shop);
    if (!shop) return <PickShop title={t("wholesale.pay.take")} icon={Banknote} question={t("wholesale.pay.who")} onPick={(s) => setShop(s.id)} onClose={onClose} />;
    if (!read.data) return <Frame title={t("wholesale.pay.take")} icon={Banknote} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
    return <PayFor key={shop} account={read.data} onChange={() => setShop(null)} onClose={onClose} />;
}

const ROUND = [250_000, 500_000, 1_000_000];

function PayFor({ account, onChange, onClose }: { account: Account; onChange: () => void; onClose: () => void }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, busy } = useWholesalePress();
    const { shop } = account;
    const balance = balanceOf(account);
    const promised = balance > 0 && shop.promise_on ? Math.min(shop.promise_amount ?? balance, balance) : 0;
    /** The next step of an agreed plan. */
    const step = account.plan?.agreed_on ? account.plan.next_amount ?? 0 : 0;
    const [id] = useState(() => crypto.randomUUID());
    const [amount, setAmount] = useState(promised || step);
    const [method, setMethod] = useState<PayMethod>("cash");
    const [asked, setAsked] = useState(false);
    const over = payOver(amount, balance);

    const half = Math.round(balance / 2 / PRICE_STEP) * PRICE_STEP;
    const quick: [number, string][] = [[promised, t("wholesale.pay.promised")], [step, t("wholesale.pay.step")], [balance, t("wholesale.pay.all")], [half, t("wholesale.pay.half")], ...ROUND.map((n): [number, string] => [n, formatCount(n)])];
    const choices = quick.filter(([n], i) => n > 0 && quick.findIndex(([other]) => other === n) === i);
    const write = (next: number) => { setAmount(next); setAsked(false); };

    const save = async (sure: boolean) => {
        if (!amount) return;
        if (!sure && over >= PAY_OVER) return setAsked(true);
        const done = await press((calls) => calls.savePayment({ id, shopId: shop.id, amount, method }));
        if (done) open({ kind: "paper", moveId: id, fresh: "new" });
    };

    return (
        <Frame
            title={t("wholesale.pay.take")} icon={Banknote} onClose={onClose} head={<WindowShop name={shop.name} onChange={onChange} />}
            footer={asked
                ? <Asked question={t("wholesale.pay.over", { over: formatCount(over) })} yes={t("wholesale.yesRight")} back={t("wholesale.pay.fixAmount")} busy={busy} onYes={() => void save(true)} onBack={() => { setAsked(false); document.getElementById("wholesale-pay")?.focus(); }} />
                : <button type="button" disabled={!amount || busy} onClick={() => void save(false)} className={cn(SAVE_BUTTON, "ms-auto max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.pay.save")}</button>}
        >
            <div className="grid items-start gap-x-6 gap-y-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <div className="grid gap-4">
                    <div>
                        <label htmlFor="wholesale-pay" className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.pay.howMuch")}</label>
                        <div className="mt-2 flex items-baseline gap-3 border-b-[3px] border-foreground pb-1.5">
                            <AmountField id="wholesale-pay" autoFocus placeholder="0" value={amount} onAmount={write} className={cn("w-full min-w-0 bg-transparent text-[48px] font-bold leading-tight text-foreground outline-none placeholder:text-muted-foreground", DISPLAY)} />
                            <span className="text-base font-semibold text-muted-foreground">{t("wholesale.currency")}</span>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">{choices.map(([n, words]) => <button key={n} type="button" aria-pressed={amount === n} onClick={() => write(n)} className={CHOICE}>{words}</button>)}</div>
                    <Segments label={t("wholesale.pay.how")} options={payMethods(t)} value={method} onPick={setMethod} />
                </div>
                <AfterPaying account={account} amount={amount} />
            </div>
        </Frame>
    );
}

/** The account as this payment leaves it. */
function AfterPaying({ account, amount }: { account: Account; amount: number }) {
    const { t } = useLanguage();
    const after = balanceOf(account) - amount;
    const { debts } = closeOldestFirst(openDebts(account).map((move) => ({ ...move, left: move.owed })), amount);
    const tone = SKY_OF[standingOf({ balance: after, late: debts.reduce((sum, d) => sum + (d.late ? d.after : 0), Math.max(0, lateSteps(account.plan) - amount)), debt_limit: account.shop.debt_limit })];
    const days = accountDays(account).slice(-5).map((d) => Math.max(0, d.balance));
    const points = [...days, Math.max(0, after)];
    return (
        <div className="grid gap-4">
            <div className="flex h-[270px] flex-col overflow-hidden rounded-[22px] transition-colors duration-300 max-md:h-[220px]" style={hillCard(tone)}>
                <div className="px-6 pt-4">
                    <p className="text-base font-bold">{after < 0 ? t("wholesale.pay.becomesHis") : t("wholesale.pay.left")}</p>
                    <p className={cn("text-[48px] font-bold leading-none", DISPLAY)}>{after === 0 ? t("wholesale.clean") : <RollingNumber value={Math.abs(after)} format={formatCount} />}</p>
                </div>
                <HillChart className="min-h-0 flex-1" label={t("wholesale.pay.left")} tone={tone} highlight={points.length - 1} strip={{ from: 0, ground: 26 }} points={points.map((value, i) => ({ label: String(i + 1), value, text: "" }))} />
            </div>
            {debts.length === 0 ? <p className="text-sm font-medium text-muted-foreground">{t("wholesale.pay.noneOpen")}</p> : (
                <ul className="grid gap-3">
                    {debts.map((debt) => (
                        <li key={debt.id} className="grid grid-cols-[minmax(0,1fr)_minmax(60px,1.4fr)_auto] items-center gap-x-4 text-[15px] font-semibold text-foreground">
                            <span className="truncate [unicode-bidi:plaintext]">{moveName(t, debt)}</span>
                            <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-[#f1ebdf] dark:bg-white/[0.08]"><i className="block h-full rounded-full bg-[#1f7a4a] transition-[width] duration-300" style={{ width: `${(debt.pays / debt.left) * 100}%` }} /></span>
                            <span className={cn("text-right font-bold", debt.after === 0 && GREEN_WORDS)}>{debt.after === 0 ? t("wholesale.pay.closed") : t("wholesale.move.left", { amount: formatCount(debt.after) })}</span>
                            <span className="col-span-3 text-sm font-medium [unicode-bidi:plaintext] text-muted-foreground">{t("wholesale.pay.of", { amount: formatCount(debt.left) })}{debt.pays > 0 && <>{t("wholesale.comma")}{t("wholesale.pay.takes")} <Amount value={debt.pays} /></>}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
