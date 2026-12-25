"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Hash, House, Link2, Smartphone, Ticket, Tickets } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { useCreateCodes } from "@/hooks/use-offer-codes";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useStoreEditorCodes } from "@/hooks/use-store-editor-codes";
import { toast } from "@/hooks/use-toast";
import { dayEnd, draftFromRow, type BuilderOfferRow } from "@/lib/offers/builder-model";
import { rewardWords } from "@/lib/offers/builder-words";
import { baghdadDay, shortDay } from "@/lib/offers/offer-dates";
import { BATCH_MAX, CODE_PATTERN, cleanCode, codeLink, giveDraft, giveOk, randomCode, randomCodes, type CodeRow, type Give } from "@/lib/offers/offer-codes";
import { offerSaveRefusal } from "@/lib/offers/offers-view";
import { cn } from "@/lib/utils";
import { LossDialog } from "../offer-dialogs";
import { SOLID_BTN } from "../offers-subpage";
import { FIELD, ProductThumb, QUIET_BTN } from "../offers-ui";
import { ProductSearch } from "../product-search";
import { ChoiceTile, CodeField, GiveFields, Labelled, NumberField, Part } from "./code-fields";
import { CopyButton } from "./copy-button";
import { Coupon, useGiveFace } from "./coupon";

type Kind = "code" | "link" | "batch";
const KINDS = [
    { kind: "code", icon: Ticket },
    { kind: "link", icon: Link2 },
    { kind: "batch", icon: Tickets },
] as const;

interface Props {
    offers: readonly BuilderOfferRow[];
    codes: readonly CodeRow[];
    storeUrl: string;
    /** The offer just made in the builder, when it sent the merchant here. */
    offerId: string | null;
    onClose: () => void;
}

/** One new code, an ad link, or a batch of one-use codes: what it opens, its
 *  limits, and the coupon it makes beside the form. */
export function NewCodeDialog({ offers, codes, storeUrl, offerId, onClose }: Props) {
    const { t } = useLanguage();
    const create = useCreateCodes();
    const faceOf = useGiveFace();
    const { products } = useProductsCrud();
    const [kind, setKind] = useState<Kind>("code");
    const [give, setGive] = useState<Give>(offerId ? { kind: "offer", offerId } : { kind: "percent", value: 10 });
    const [code, setCode] = useState("");
    const [label, setLabel] = useState("");
    const [count, setCount] = useState<number | null>(100);
    const [landing, setLanding] = useState<string | null>(null);
    const [picking, setPicking] = useState(false);
    const [maxUses, setMaxUses] = useState<number | null>(null);
    const [once, setOnce] = useState(true);
    const [endsOn, setEndsOn] = useState("");
    const [askLoss, setAskLoss] = useState(false);
    const [refused, setRefused] = useState<string | null>(null);
    const [made, setMade] = useState<string[] | null>(null);
    const [today] = useState(() => baghdadDay(Date.now()));

    const keyOffers = useMemo(() => offers.filter((o) => o.access === "key"), [offers]);
    const old = useStoreEditorCodes();
    const existing = useMemo(() => new Set([...codes, ...(old.data ?? [])].map((c) => c.code.trim().toLowerCase())), [codes, old.data]);
    const taken = kind === "code" && code !== "" && (existing.has(code.toLowerCase()) || refused === code);
    const picked = give.kind === "offer" ? keyOffers.find((o) => o.id === give.offerId) : undefined;
    const draft = picked ? draftFromRow(picked) : giveDraft(give);
    const landingProduct = products.find((p) => p.id === landing);
    const ready =
        giveOk(give) &&
        (kind !== "code" || (CODE_PATTERN.test(code) && !taken)) &&
        (kind !== "link" || label.trim() !== "") &&
        (kind !== "batch" || (count !== null && count >= 2 && count <= BATCH_MAX && (code === "" || code.length <= 20)));

    const pickKind = (next: Kind) => {
        setKind(next);
        // Only a link can open nothing and still be useful: it counts an ad.
        if (next !== "link" && give.kind === "none") setGive({ kind: "percent", value: 10 });
    };

    const save = (confirmLoss: boolean) => {
        const list = kind === "code" ? [code] : kind === "link" ? [randomCode()] : randomCodes(count ?? 0, code);
        create.mutate(
            {
                codes: {
                    codes: list,
                    kind: kind === "link" ? "link" : "code",
                    label: kind === "code" ? null : label.trim() || null,
                    batch: kind === "batch",
                    landingProductId: kind === "link" ? landing : null,
                    endsAt: endsOn ? dayEnd(endsOn) : null,
                    maxUses: kind === "batch" ? 1 : maxUses,
                    oncePerPhone: once,
                },
                offer: give.kind === "offer" ? { id: give.offerId } : draft ? { draft, name: `${rewardWords(draft, t)} · ${kind === "code" ? code : label.trim() || code}` } : null,
                partner: null,
                confirmLoss,
            },
            {
                onSuccess: (saved) => {
                    setAskLoss(false);
                    setMade(saved);
                },
                onError: (error) => {
                    const why = offerSaveRefusal(error);
                    setAskLoss(why === "below_cost" && !confirmLoss);
                    if (why === "below_cost" && !confirmLoss) return;
                    if (why === "duplicate") setRefused(code);
                    toast({ title: t(why === "duplicate" ? "offers.cd.taken" : why === "cost_missing" ? "offers.cd.costMissing" : "offers.cd.saveFailed"), variant: "error" });
                },
            },
        );
    };

    const another = () => {
        setMade(null);
        setCode("");
        setLabel("");
    };

    if (askLoss) return <LossDialog lossPerUnit={null} busy={create.isPending} onConfirm={() => save(true)} onCancel={() => setAskLoss(false)} />;

    const shownCode = made ? made[0] : kind === "code" ? code : kind === "link" ? label : `${code ? `${code}-` : ""}7KX2MP`;
    const coupon = (
        <Coupon face={faceOf(draft)} code={shownCode}>
            {kind === "batch" && (
                <span className="flex items-center gap-1.5">
                    <Tickets className="h-3.5 w-3.5" aria-hidden="true" />
                    <span dir="auto">{t("offers.cd.batch", { count: made?.length ?? count ?? 0 })}</span>
                </span>
            )}
            {kind !== "batch" && maxUses !== null && (
                <span className="flex items-center gap-1.5">
                    <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                    {maxUses.toLocaleString("en-US")}
                </span>
            )}
            {once && (
                <span className="flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("offers.cd.n.once")}
                </span>
            )}
            {endsOn && (
                <span className="flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span dir="auto">{t("offers.cd.until", { day: shortDay(endsOn) })}</span>
                </span>
            )}
        </Coupon>
    );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={made ? "md:max-w-lg" : "md:max-w-[1040px]"} data-testid="offer-new-code">
                <DialogHeader>
                    <DialogTitle>{t(made ? "offers.cd.n.done" : "offers.cd.n.title")}</DialogTitle>
                    <DialogDescription className="sr-only">{t("offers.cd.subtitle")}</DialogDescription>
                </DialogHeader>
                {made ? (
                    <div className="flex flex-col gap-4" data-testid="offer-code-made">
                        {coupon}
                        <div className="flex gap-2">
                            {kind !== "link" && <CopyButton wide className="flex-1" text={() => made.join("\n")} label={t(kind === "batch" ? "offers.cd.copyAll" : "offers.cd.copy")} testId="offer-code-copy" />}
                            {kind !== "batch" && <CopyButton wide link className="flex-1" text={() => codeLink(storeUrl, made[0])} label={t("offers.cd.copyLink")} testId="offer-code-copy-link" />}
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_320px]">
                        <div className="flex flex-col gap-6">
                            <Part title={t("offers.cd.n.what")}>
                                <div className="grid grid-cols-3 gap-2">
                                    {KINDS.map((k) => (
                                        <ChoiceTile key={k.kind} icon={k.icon} title={t(`offers.cd.n.kind.${k.kind}`)} hint={t(`offers.cd.n.kind.${k.kind}Hint`)} on={kind === k.kind} onPick={() => pickKind(k.kind)} testId={`offer-code-kind-${k.kind}`} />
                                    ))}
                                </div>
                                {kind === "code" && <CodeField value={code} onChange={setCode} taken={taken} />}
                                {kind === "link" && (
                                    <Labelled label={t("offers.cd.n.linkName")}>
                                        <input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder={t("offers.cd.n.linkNameHint")} className={FIELD} dir="auto" data-testid="offer-code-label" />
                                    </Labelled>
                                )}
                                {kind === "batch" && (
                                    <div className="grid grid-cols-3 gap-3">
                                        <Labelled label={t("offers.cd.n.count")} hint={`2 - ${BATCH_MAX}`}>
                                            <NumberField value={count} onChange={setCount} testId="offer-code-count" />
                                        </Labelled>
                                        <Labelled label={t("offers.cd.n.prefix")}>
                                            <input value={code} onChange={(e) => setCode(cleanCode(e.target.value).slice(0, 20))} placeholder="GIFT" className={cn(FIELD, "font-mono font-bold")} data-testid="offer-code-prefix" />
                                        </Labelled>
                                        <Labelled label={t("offers.cd.n.batchName")}>
                                            <input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder={t("offers.cd.n.batchNameHint")} className={FIELD} dir="auto" />
                                        </Labelled>
                                    </div>
                                )}
                            </Part>
                            <Part title={t("offers.cd.n.gives")}>
                                <GiveFields give={give} onChange={setGive} offers={keyOffers} allowNone={kind === "link"} />
                            </Part>
                            {kind === "link" && (
                                <Part title={t("offers.cd.n.landing")}>
                                    {picking ? (
                                        <ProductSearch
                                            products={products}
                                            onPickProduct={(id) => {
                                                setLanding(id);
                                                setPicking(false);
                                            }}
                                            onClose={() => setPicking(false)}
                                        />
                                    ) : (
                                        <div className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] p-3">
                                            {landingProduct ? (
                                                <ProductThumb src={landingProduct.image_url} size={44} />
                                            ) : (
                                                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--background-soft)]" aria-hidden="true">
                                                    <House className="h-5 w-5" />
                                                </span>
                                            )}
                                            <span className="min-w-0 flex-1 truncate text-left text-sm font-bold text-foreground" dir="auto">
                                                {landingProduct ? landingProduct.name : t("offers.cd.n.home")}
                                            </span>
                                            {landingProduct && (
                                                <button type="button" onClick={() => setLanding(null)} className="text-sm font-bold text-muted hover:text-foreground">
                                                    {t("offers.cd.n.home")}
                                                </button>
                                            )}
                                            <button type="button" onClick={() => setPicking(true)} className="text-sm font-bold text-foreground underline" data-testid="offer-code-landing">
                                                {t(landingProduct ? "offers.cd.n.product" : "offers.cd.n.pickProduct")}
                                            </button>
                                        </div>
                                    )}
                                </Part>
                            )}
                            <Part title={t("offers.cd.n.limits")}>
                                <div className="grid grid-cols-3 items-end gap-3">
                                    {kind !== "batch" && (
                                        <Labelled label={t("offers.cd.n.max")}>
                                            <NumberField value={maxUses} onChange={(v) => setMaxUses(v === null ? null : Math.min(v, 100_000))} placeholder={t("offers.cd.n.noMax")} testId="offer-code-max" />
                                        </Labelled>
                                    )}
                                    <Labelled label={t("offers.cd.n.ends")}>
                                        <input type="date" min={today} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={FIELD} data-testid="offer-code-ends" />
                                    </Labelled>
                                    <label className="flex h-12 items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] px-4 text-sm font-semibold text-foreground">
                                        {t("offers.cd.n.once")}
                                        <Switch checked={once} onCheckedChange={setOnce} data-testid="offer-code-once" />
                                    </label>
                                </div>
                            </Part>
                        </div>
                        <aside className="rounded-[24px] bg-[var(--background-soft)] p-4 md:self-start">{coupon}</aside>
                    </div>
                )}
                <DialogFooter className="sticky bottom-0 z-10 mt-4 gap-2 bg-[var(--card-bg)] dark:bg-[#1A1A1A]">
                    {made ? (
                        <>
                            <button type="button" onClick={another} className={QUIET_BTN}>
                                {t("offers.cd.n.another")}
                            </button>
                            <button type="button" onClick={onClose} className={SOLID_BTN} data-testid="offer-code-close">
                                {t("offers.cd.n.close")}
                            </button>
                        </>
                    ) : (
                        <>
                            <button type="button" onClick={onClose} className={QUIET_BTN}>
                                {t("offers.cd.n.cancel")}
                            </button>
                            <button type="button" onClick={() => save(false)} disabled={!ready || create.isPending} className={SOLID_BTN} data-testid="offer-code-save">
                                {kind === "batch" ? t("offers.cd.n.saveMany", { n: count ?? 0 }) : t("offers.cd.n.save")}
                            </button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
