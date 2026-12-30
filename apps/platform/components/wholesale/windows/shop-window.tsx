"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Archive, Check, ChevronDown, Store } from "lucide-react";
import { formatIraqiPhoneDisplay, governorateLabel, IRAQ_GOVERNORATES, normalizeIraqiMobile } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesaleAccount } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { balanceOf, lateOf } from "@/lib/wholesale/account-view";
import type { ShopToSave } from "@/lib/wholesale/calls";
import type { Account, ShopLevel } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { AmountField } from "../amount-field";
import { FIELD, LINK_BUTTON, RED_WORDS, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { Segments } from "../segments";
import { ShopFace } from "../shop-face";
import { shopPlace } from "../shop-place";
import { Frame } from "./frame";
import { WindowWaiting } from "./pick-shop";

const USUAL_LIMIT = 1_500_000;
/** How long an old debt has been there, said roughly: under two weeks, up to a month, longer. */
const SINCE = { new: 7, month: 20, old: 45 } as const;

/** A debt with no agreed day is late after thirty days. */
const LATE_AFTER = 30;

/** A new shop, or the details of one. Its face is drawn while they type. */
export function ShopWindow({ shopId, onClose }: { shopId?: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId ?? null);
    if (!shopId) return <ShopForm onClose={onClose} />;
    if (read.data) return <ShopForm account={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.shop.edit")} icon={Store} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

interface Form {
    name: string;
    contact: string;
    city: string;
    area: string;
    phone: string;
    level: ShopLevel;
    limit: number;
    open: number;
    since: keyof typeof SINCE;
}

function formOf(account?: Account): Form {
    const shop = account?.shop;
    return {
        name: shop?.name ?? "", contact: shop?.contact ?? "", city: shop?.city ?? "BGD", area: shop?.area ?? "",
        phone: shop?.phone ? formatIraqiPhoneDisplay(shop.phone) : "", level: shop?.level ?? "small", limit: shop?.debt_limit ?? USUAL_LIMIT,
        open: account?.moves.find((m) => m.kind === "open" && !m.voided)?.amount ?? 0, since: "month",
    };
}

function ShopForm({ account, onClose }: { account?: Account; onClose: () => void }) {
    const { t, language } = useLanguage();
    const router = useRouter();
    const { press, busy, said } = useWholesaleMoves();
    const [id] = useState(() => account?.shop.id ?? crypto.randomUUID());
    const [was] = useState(() => formOf(account));
    const [form, setForm] = useState(was);
    const [tried, setTried] = useState(false);
    const write = (change: Partial<Form>) => setForm((now) => ({ ...now, ...change }));

    const name = form.name.trim();
    const phone = form.phone.trim() ? normalizeIraqiMobile(form.phone) : "";
    const nameWrong = tried && !name, phoneWrong = tried && phone === null;
    // An old debt starts with the shop, or is corrected later; one that was never there is not added to a shop with moves.
    const hadOpen = was.open > 0;
    const asksOpen = !account || hadOpen;

    const save = async () => {
        setTried(true);
        if (!name) return document.getElementById("wholesale-shop-name")?.focus();
        if (phone === null) return document.getElementById("wholesale-shop-phone")?.focus();
        const shop: ShopToSave = {
            id, name, contact: form.contact.trim(), city: form.city, area: form.area.trim(), phone, level: form.level, debt_limit: form.limit,
            ...(!account ? { open_amount: form.open, open_days: SINCE[form.since] } : form.open !== was.open ? { open_amount: form.open } : {}),
        };
        if (!(await press((calls) => calls.saveShop(shop)))) return;
        onClose();
        if (account) return void toast.success(t("wholesale.shopForm.saved"));
        toast.success(t("wholesale.shopForm.added", { name }));
        router.push(`/wholesale/shops/${id}`);
    };
    const putAway = async () => {
        if (!(await press((calls) => calls.markShop(id, "archive")))) return;
        onClose();
        said(t("wholesale.shopForm.putAway", { name: was.name }), () => void press((calls) => calls.markShop(id, "bring_back")));
        router.push("/wholesale/shops");
    };

    const balance = account ? balanceOf(account) + form.open - was.open : form.open;
    const points = account ? account.moves.flatMap((m) => (m.balance === null ? [] : [m.balance])).slice(-7) : [form.open];
    const oldDebtLate = !account && form.open > 0 && SINCE[form.since] > LATE_AFTER;
    return (
        <Frame
            title={account ? t("wholesale.shop.edit") : t("wholesale.shop.new")} icon={Store} size="m" onClose={onClose}
            footer={(
                <>
                    {account && !account.shop.archived && balance === 0 && <button type="button" disabled={busy} onClick={() => void putAway()} className={cn(LINK_BUTTON, "text-muted-foreground")}><Archive className="size-4" aria-hidden="true" />{t("wholesale.shopForm.archive")}</button>}
                    <button type="button" disabled={busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "ms-auto max-md:w-full")}><Check className="size-5" aria-hidden="true" />{account ? t("wholesale.save") : t("wholesale.shopForm.add")}</button>
                </>
            )}
        >
            <div className="grid items-start gap-6 md:grid-cols-[300px_minmax(0,1fr)]">
                <ShopFace
                    className="rounded-[24px]"
                    shop={{ name: form.name || t("wholesale.shopForm.name"), balance, late: account ? lateOf(account).amount : oldDebtLate ? form.open : 0, debt_limit: form.limit, points }}
                    foot={[shopPlace(form, language), form.contact].filter(Boolean).join(t("wholesale.comma"))}
                />
                <div className="grid gap-4">
                    <Labelled text={t("wholesale.shopForm.name")} wrong={nameWrong && t("wholesale.shopForm.nameWrong")}>
                        <input id="wholesale-shop-name" autoFocus={!account} autoComplete="off" maxLength={60} value={form.name} aria-invalid={nameWrong} onChange={(e) => write({ name: e.target.value })} className={FIELD} />
                    </Labelled>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Labelled text={t("wholesale.shopForm.contact")}><input autoComplete="off" maxLength={60} value={form.contact} onChange={(e) => write({ contact: e.target.value })} className={FIELD} /></Labelled>
                        <Labelled text={t("wholesale.shopForm.phone")} wrong={phoneWrong && t("wholesale.shopForm.phoneWrong")}>
                            <input id="wholesale-shop-phone" type="tel" dir="ltr" autoComplete="off" maxLength={20} placeholder="0770 000 0000" value={form.phone} aria-invalid={phoneWrong} onChange={(e) => write({ phone: e.target.value })} onBlur={() => { if (phone) write({ phone: formatIraqiPhoneDisplay(phone) }); }} className={FIELD} />
                        </Labelled>
                        <Labelled text={t("wholesale.shopForm.city")}>
                            <span className="relative block">
                                <select value={form.city} onChange={(e) => write({ city: e.target.value })} className={cn(FIELD, "appearance-none pe-11")}>{IRAQ_GOVERNORATES.map((g) => <option key={g.oms_code} value={g.oms_code}>{governorateLabel(g.oms_code, language)}</option>)}</select>
                                <ChevronDown className="pointer-events-none absolute end-4 top-1/2 size-4 -translate-y-1/2 text-foreground" aria-hidden="true" />
                            </span>
                        </Labelled>
                        <Labelled text={t("wholesale.shopForm.area")}><input autoComplete="off" maxLength={60} value={form.area} onChange={(e) => write({ area: e.target.value })} className={FIELD} /></Labelled>
                    </div>
                    <Labelled as="div" text={t("wholesale.shopForm.level")}><Segments label={t("wholesale.shopForm.level")} options={[["small", t("wholesale.level.small")], ["big", t("wholesale.level.big")]]} value={form.level} onPick={(level) => write({ level })} /></Labelled>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Labelled text={t("wholesale.shopForm.limit")}><AmountField value={form.limit} placeholder="0" onAmount={(limit) => write({ limit })} className={FIELD} /></Labelled>
                        {asksOpen && <Labelled text={account ? t("wholesale.shopForm.openWas") : t("wholesale.shopForm.open")}><AmountField value={form.open} placeholder="0" onAmount={(open) => write({ open })} className={FIELD} /></Labelled>}
                    </div>
                    {!account && form.open > 0 && <Labelled as="div" text={t("wholesale.shopForm.since")}><Segments label={t("wholesale.shopForm.since")} options={[["new", t("wholesale.age.new")], ["month", t("wholesale.age.month")], ["old", t("wholesale.age.old")]]} value={form.since} onPick={(since) => write({ since })} /></Labelled>}
                </div>
            </div>
        </Frame>
    );
}

function Labelled({ text, wrong, as: Tag = "label", children }: { text: string; wrong?: string | false; as?: "label" | "div"; children: ReactNode }) {
    return (
        <Tag className="grid content-start gap-1.5">
            <span className="text-[15px] font-semibold text-muted-foreground">{text}</span>
            {children}
            {wrong && <em role="alert" className={cn("text-sm font-semibold not-italic", RED_WORDS)}>{wrong}</em>}
        </Tag>
    );
}
