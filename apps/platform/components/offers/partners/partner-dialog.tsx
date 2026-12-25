"use client";

import { useMemo, useState } from "react";
import { Banknote, Percent, Trash2, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { governorateFees, feesAtAGlance, useStoreShipping } from "@/components/settings/delivery-fees-summary";
import { usePlanLimitsList } from "@/hooks/use-billing";
import { useLanguage } from "@/hooks/use-language";
import { useCreateCodes, useDeletePartner, useUpdatePartner, type NewPartner } from "@/hooks/use-offer-codes";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useStoreEditorCodes } from "@/hooks/use-store-editor-codes";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { draftFromRow, type BuilderOfferRow } from "@/lib/offers/builder-model";
import { CODE_PATTERN, PLATFORMS, codeLink, commissionOk, dealFigures, giveDraft, giveOk, offerForGive, offersLeftBehind, type Balance, type CodeRow, type Commission, type Give, type Partner, type Platform } from "@/lib/offers/offer-codes";
import { offerSaveRefusal, storePrice } from "@/lib/offers/offers-view";
import { cn } from "@/lib/utils";
import { CodeField, ChoiceTile, GiveFields, Labelled, NumberField, Part } from "../codes/code-fields";
import { CopyButton } from "../codes/copy-button";
import { Coupon, useGiveFace } from "../codes/coupon";
import { DeleteDialog } from "../codes/delete-dialog";
import { LossDialog } from "../offer-dialogs";
import { SOLID_BTN, WINE, WINE_SOFT } from "../offers-subpage";
import { FIELD, QUIET_BTN, TRASH_BTN } from "../offers-ui";
import { MoneyFigure } from "../results/money-figure";
import { PLATFORM_ICONS } from "./platform-mark";

interface Props {
    /** The partner to change; null = a new one, with their first code. */
    partner: Partner | null;
    /** What they brought and were paid; only one with nothing yet can be deleted. */
    balance: Balance | null;
    /** Their codes need the products permission besides the money one. */
    canMake: boolean;
    offers: readonly BuilderOfferRow[];
    codes: readonly CodeRow[];
    storeUrl: string;
    onClose: () => void;
}

/** A creator or partner: who they are, what they earn, what their shopper
 *  gets and their code, with one order's figures beside it. */
export function PartnerDialog({ partner, balance, canMake, offers, codes, storeUrl, onClose }: Props) {
    const { t } = useLanguage();
    const faceOf = useGiveFace();
    const create = useCreateCodes();
    const update = useUpdatePartner();
    const remove = useDeletePartner();
    const theirCodes = useMemo(() => (partner ? codes.filter((c) => c.partner_id === partner.id) : []), [codes, partner]);
    const running = theirCodes.some((c) => c.is_active);
    const { products } = useProductsCrud();
    const plans = usePlanLimitsList();
    const tenant = useTenant();
    const shipping = useStoreShipping();
    const old = useStoreEditorCodes();
    const [name, setName] = useState(partner?.name ?? "");
    const [platform, setPlatform] = useState<Platform>(partner?.platform ?? "instagram");
    const [handle, setHandle] = useState(partner?.handle ?? "");
    const [phone, setPhone] = useState(partner?.phone ?? "");
    const [commission, setCommission] = useState<Commission>(partner ? { kind: partner.commission_kind, value: partner.commission_value } : { kind: "fixed", value: 2_000 });
    const [give, setGive] = useState<Give>({ kind: "percent", value: 10 });
    const [code, setCode] = useState("");
    const [refused, setRefused] = useState<string | null>(null);
    const [codesOn, setCodesOn] = useState(running);
    const [askLoss, setAskLoss] = useState(false);
    const [askDelete, setAskDelete] = useState(false);
    const [made, setMade] = useState<string | null>(null);

    const keyOffers = useMemo(() => offers.filter((o) => o.access === "key"), [offers]);
    const existing = useMemo(() => new Set([...codes, ...(old.data ?? [])].map((c) => c.code.trim().toLowerCase())), [codes, old.data]);
    const taken = code !== "" && (existing.has(code.toLowerCase()) || refused === code);
    const picked = give.kind === "offer" ? keyOffers.find((o) => o.id === give.offerId) : undefined;
    const draft = picked ? draftFromRow(picked) : giveDraft(give);

    // A partner being changed is shown with the offer their first code opens.
    const theirOffer = offers.find((o) => o.id === theirCodes[0]?.offer_id);
    const shownDraft = partner ? (theirOffer ? draftFromRow(theirOffer) : null) : draft;
    const shownGive: Give =
        shownDraft?.rewardKind === "percent" || shownDraft?.rewardKind === "order_amount" ? { kind: shownDraft.rewardKind, value: shownDraft.rewardValue } : shownDraft?.rewardKind === "free_delivery" ? { kind: "free_delivery" } : { kind: "none" };
    // An offer on some products, or with its own price, has no single figure per order.
    const figuresFit = !shownDraft || (shownDraft.scopeKind === "store" && ["percent", "order_amount", "free_delivery"].includes(shownDraft.rewardKind));
    const priced = useMemo(() => products.filter((p) => !p.is_archived && !p.is_supply && p.status === "active").map((p) => ({ price: storePrice(p), cost: p.cost ?? 0 })), [products]);
    const perOrder = plans.data?.find((pl) => pl.plan === tenant.data?.plan)?.order_price_iqd ?? 0;
    const glance = feesAtAGlance(governorateFees(shipping.data ?? null));
    const figures = commissionOk(commission) && figuresFit ? dealFigures(priced, shownGive, commission, perOrder, Math.max(glance.baghdad, glance.otherMax)) : null;

    const busy = create.isPending || update.isPending;
    const ready = name.trim() !== "" && commissionOk(commission) && (partner !== null || (giveOk(give) && CODE_PATTERN.test(code) && !taken));

    const save = (confirmLoss: boolean) => {
        if (commission.value === null) return;
        const who: NewPartner = {
            name: name.trim(),
            platform,
            handle: handle.trim() || null,
            phone: phone.trim() || null,
            commission_kind: commission.kind,
            commission_value: commission.value,
        };
        const onError = (error: unknown) => {
            const why = offerSaveRefusal(error);
            if (why === "below_cost" && !confirmLoss) return setAskLoss(true);
            setAskLoss(false);
            if (why === "duplicate") setRefused(code);
            toast({ title: t(why === "duplicate" ? "offers.cd.taken" : why === "cost_missing" ? "offers.cd.costMissing" : "offers.cd.saveFailed"), variant: "error" });
        };
        if (partner) {
            update.mutate(
                { id: partner.id, who, codesOn: codesOn === running ? undefined : codesOn },
                {
                    onSuccess: () => {
                        toast({ title: t("offers.pt.n.saved"), variant: "success" });
                        onClose();
                    },
                    onError,
                },
            );
            return;
        }
        create.mutate(
            {
                codes: { codes: [code], kind: "code", label: null, batch: false, landingProductId: null, endsAt: null, maxUses: null, oncePerPhone: true },
                offer: offerForGive(give, offers, t),
                partner: who,
                confirmLoss,
            },
            {
                onSuccess: () => {
                    setAskLoss(false);
                    setMade(code);
                },
                onError,
            },
        );
    };

    if (askLoss) return <LossDialog lossPerUnit={null} busy={busy} onConfirm={() => save(true)} onCancel={() => setAskLoss(false)} />;

    if (askDelete && partner)
        return (
            <DeleteDialog
                name={partner.name}
                body={t("offers.pt.del.body")}
                offers={offersLeftBehind(theirCodes, codes, offers)}
                busy={remove.isPending}
                onCancel={() => setAskDelete(false)}
                onConfirm={(offerIds) =>
                    remove.mutate(
                        { id: partner.id, offerIds },
                        {
                            onSuccess: (stayed) => {
                                toast({ title: t("offers.cd.deleted"), description: stayed > 0 ? t("offers.cd.del.offerStays") : undefined, variant: "success" });
                                onClose();
                            },
                            onError: (error) => {
                                setAskDelete(false);
                                toast({ title: t("code" in error && error.code === "23503" ? "offers.pt.deleteUsed" : "offers.cd.saveFailed"), variant: "error" });
                            },
                        },
                    )
                }
            />
        );

    const nothingYet = balance !== null && [balance.delivered, balance.open, balance.returned, balance.cancelled, balance.paid].every((n) => n === 0);
    const shownCode = partner ? (theirCodes[0]?.code ?? "") : code;
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={made ? "md:max-w-lg" : "md:max-w-[1040px]"} data-testid="offer-partner-dialog">
                <DialogHeader>
                    <DialogTitle>{made ? t("offers.cd.n.done") : partner ? t("offers.pt.n.editTitle", { name: partner.name }) : t("offers.pt.n.title")}</DialogTitle>
                    <DialogDescription className="sr-only">{t("offers.pt.subtitle")}</DialogDescription>
                </DialogHeader>
                {made ? (
                    <div className="flex flex-col gap-4" data-testid="offer-partner-made">
                        <Coupon face={faceOf(draft)} code={made}>
                            <span className="text-left text-sm font-bold text-foreground" dir="auto">
                                {name}
                            </span>
                        </Coupon>
                        <div className="flex gap-2">
                            <CopyButton wide className="flex-1" text={() => made} label={t("offers.cd.copy")} />
                            <CopyButton wide link className="flex-1" text={() => codeLink(storeUrl, made)} label={t("offers.cd.copyLink")} />
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_320px]">
                        <div className="flex flex-col gap-6">
                            <Part title={t("offers.pt.n.who")}>
                                <div className="flex flex-wrap gap-1" role="group" aria-label={t("offers.pt.n.handle")}>
                                    {PLATFORMS.map((p) => {
                                        const Icon = PLATFORM_ICONS[p];
                                        return (
                                            <button
                                                key={p}
                                                type="button"
                                                aria-pressed={platform === p}
                                                onClick={() => setPlatform(p)}
                                                className={cn("inline-flex h-10 items-center gap-1 rounded-full border px-2 text-[13px] font-bold", platform === p ? cn("border-current", WINE_SOFT) : "border-[var(--card-border)] text-foreground hover:border-[var(--ink)]/50")}
                                                data-testid={`offer-partner-platform-${p}`}
                                            >
                                                <Icon className="h-4 w-4" aria-hidden="true" />
                                                {t(`offers.pt.pf.${p}`)}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="grid grid-cols-3 gap-3">
                                    <Labelled label={t("offers.pt.n.name")}>
                                        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={cn(FIELD, "font-bold")} dir="auto" data-testid="offer-partner-name" />
                                    </Labelled>
                                    <Labelled label={t("offers.pt.n.handle")}>
                                        <input value={handle} maxLength={80} onChange={(e) => setHandle(e.target.value)} placeholder="@" className={FIELD} />
                                    </Labelled>
                                    <Labelled label={t("offers.pt.n.phone")} hint={t("offers.pt.n.phoneHint")}>
                                        <input value={phone} maxLength={20} inputMode="tel" onChange={(e) => setPhone(e.target.value)} placeholder="07…" className={FIELD} data-testid="offer-partner-phone" />
                                    </Labelled>
                                </div>
                            </Part>
                            <Part title={t("offers.pt.n.gets")}>
                                <div className="grid grid-cols-[1fr_1fr_1.4fr] items-stretch gap-3">
                                    <ChoiceTile icon={Banknote} title={t("offers.pt.n.fixed")} on={commission.kind === "fixed"} onPick={() => commission.kind !== "fixed" && setCommission({ kind: "fixed", value: 2_000 })} testId="offer-commission-fixed" />
                                    <ChoiceTile icon={Percent} title={t("offers.pt.n.percent")} on={commission.kind === "percent"} onPick={() => commission.kind !== "percent" && setCommission({ kind: "percent", value: 10 })} testId="offer-commission-percent" />
                                    <div className="flex flex-col justify-center">
                                        <NumberField value={commission.value} onChange={(value) => setCommission({ ...commission, value })} unit={commission.kind === "percent" ? "%" : t("offers.bo.iqd")} testId="offer-commission-value" />
                                    </div>
                                </div>
                                {partner && (
                                    <p className="text-left text-xs text-muted" dir="auto">
                                        {t("offers.pt.n.newOrders")}
                                    </p>
                                )}
                            </Part>
                            {theirCodes.length > 0 && canMake && (
                                <label className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--card-border)] px-4 py-3">
                                    <span className="flex flex-col gap-0.5">
                                        <span className="text-left text-sm font-bold text-foreground">{t("offers.pt.n.codesOn")}</span>
                                        <span className="text-left text-xs text-muted" dir="auto">
                                            {t("offers.pt.n.codesOnHint")}
                                        </span>
                                    </span>
                                    <Switch checked={codesOn} onCheckedChange={setCodesOn} data-testid="offer-partner-codes-on" />
                                </label>
                            )}
                            {!partner && (
                                <>
                                    <Part title={t("offers.pt.n.shopper")}>
                                        <GiveFields give={give} onChange={setGive} offers={keyOffers} allowNone />
                                    </Part>
                                    <Part title={t("offers.pt.n.code")}>
                                        <CodeField value={code} onChange={setCode} taken={taken} />
                                    </Part>
                                </>
                            )}
                        </div>
                        <aside className="flex flex-col gap-4 rounded-[24px] bg-[var(--background-soft)] p-4 md:self-start">
                            <Coupon face={faceOf(shownDraft)} code={shownCode}>
                                <span className="truncate text-left text-sm font-bold text-foreground" dir="auto">
                                    {name}
                                </span>
                            </Coupon>
                            {figures ? (
                                <div className="flex flex-col gap-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4" data-testid="offer-deal-figures">
                                    <span className="text-left text-xs font-semibold text-muted" dir="auto">
                                        {t("offers.pt.n.on", { v: figures.price.toLocaleString("en-US") })}
                                    </span>
                                    <dl className="grid grid-cols-2 gap-3">
                                        <div className="flex flex-col gap-1">
                                            <dt className="text-left text-xs font-semibold text-muted">{t("offers.pt.n.shopperSaves")}</dt>
                                            <dd>
                                                <MoneyFigure amount={figures.shopperSaves} className="text-xl font-black" />
                                            </dd>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <dt className="text-left text-xs font-semibold text-muted">{t("offers.pt.n.partnerGets")}</dt>
                                            <dd>
                                                <MoneyFigure amount={figures.partnerGets} className="text-xl font-black" />
                                            </dd>
                                        </div>
                                        <div className={cn("col-span-2 flex flex-col gap-2 rounded-2xl p-4", figures.kept < 0 ? "bg-[#E5243B]/10" : WINE)}>
                                            <dt className="text-left text-sm font-bold">{t("offers.pt.n.kept")}</dt>
                                            <dd>
                                                <MoneyFigure amount={figures.kept} className="text-[30px] font-black leading-none" />
                                            </dd>
                                        </div>
                                    </dl>
                                    {figures.kept < 0 && (
                                        <p className="flex items-start gap-2 text-left text-xs font-semibold text-[#C81E32] dark:text-[#F87171]" role="alert">
                                            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                                            {t("offers.pt.n.loses")}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                figuresFit &&
                                commissionOk(commission) && (
                                    <p className="text-left text-xs text-muted" dir="auto">
                                        {t("offers.pt.n.noCost")}
                                    </p>
                                )
                            )}
                        </aside>
                    </div>
                )}
                <DialogFooter className="sticky bottom-0 z-10 mt-4 gap-2 bg-[var(--card-bg)] dark:bg-[#1A1A1A]">
                    {made ? (
                        <button type="button" onClick={onClose} className={SOLID_BTN}>
                            {t("offers.cd.n.close")}
                        </button>
                    ) : (
                        <>
                            {partner && canMake && nothingYet && (
                                <button type="button" onClick={() => setAskDelete(true)} disabled={busy} className={TRASH_BTN} data-testid="offer-partner-delete">
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    {t("offers.cd.delete")}
                                </button>
                            )}
                            <button type="button" onClick={onClose} className={QUIET_BTN}>
                                {t("offers.cd.n.cancel")}
                            </button>
                            <button type="button" onClick={() => save(false)} disabled={!ready || busy} className={SOLID_BTN} data-testid="offer-partner-save">
                                {t(partner ? "offers.pt.n.update" : "offers.pt.n.save")}
                            </button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
