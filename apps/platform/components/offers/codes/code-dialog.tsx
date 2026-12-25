"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Hash, House, Link2, Smartphone, Ticket, Tickets, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { useCreateCodes, useDeleteCodes, useUpdateCodes } from "@/hooks/use-offer-codes";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useStoreEditorCodes } from "@/hooks/use-store-editor-codes";
import { toast } from "@/hooks/use-toast";
import { dayEnd, draftFromRow, lastDay, type BuilderOfferRow } from "@/lib/offers/builder-model";
import { baghdadDay, shortDay } from "@/lib/offers/offer-dates";
import { BATCH_MAX, CODE_PATTERN, cleanCode, codeLink, giveDraft, giveOf, giveOk, lineName, offerForGive, offersLeftBehind, randomCode, randomCodes, type CodeLine, type CodeRow, type Give, type Partner } from "@/lib/offers/offer-codes";
import { offerSaveRefusal } from "@/lib/offers/offers-view";
import { cn } from "@/lib/utils";
import { LossDialog } from "../offer-dialogs";
import { SOLID_BTN } from "../offers-subpage";
import { FIELD, ProductThumb, QUIET_BTN, TRASH_BTN } from "../offers-ui";
import { ProductSearch } from "../product-search";
import { ChoiceTile, CodeField, GiveFields, Labelled, NumberField, Part } from "./code-fields";
import { CopyButton } from "./copy-button";
import { Coupon, useGiveFace } from "./coupon";
import { DealFigures } from "./deal-figures";
import { DeleteDialog } from "./delete-dialog";

type Kind = "code" | "link" | "batch";
const KINDS = [
    { kind: "code", icon: Ticket },
    { kind: "link", icon: Link2 },
    { kind: "batch", icon: Tickets },
] as const;

interface Props {
    /** The code, link or batch to change; null = a new one. */
    line?: CodeLine | null;
    /** The creator the code is for. */
    partner?: Partner | null;
    offers: readonly BuilderOfferRow[];
    codes: readonly CodeRow[];
    storeUrl: string;
    /** The offer just made in the builder, when it sent the merchant here. */
    offerId?: string | null;
    onClose: () => void;
}

/** A code, an ad link, or a batch of one-use codes, new or being changed:
 *  what it opens, its limits, and the coupon it makes beside the form. The
 *  code itself never changes once it is out. */
export function CodeDialog({ line = null, partner = null, offers, codes, storeUrl, offerId = null, onClose }: Props) {
    const { t } = useLanguage();
    const create = useCreateCodes();
    const update = useUpdateCodes();
    const remove = useDeleteCodes();
    const faceOf = useGiveFace();
    const { products } = useProductsCrud();
    const first = line?.first;
    const theirs = partner !== null || !!first?.partner_id;
    // What the code gives today. A code that lost its offer needs a new one.
    const [asIs] = useState<Give | null>(() => (first ? giveOf(offers.find((o) => o.id === first.offer_id)) : null));
    const [kind, setKind] = useState<Kind>(line?.kind ?? "code");
    const [give, setGive] = useState<Give>(offerId ? { kind: "offer", offerId } : asIs && (asIs.kind !== "none" || theirs || kind === "link") ? asIs : { kind: "percent", value: 10 });
    const [code, setCode] = useState("");
    const [label, setLabel] = useState(first?.label ?? "");
    const [count, setCount] = useState<number | null>(line?.codes.length ?? 100);
    const [landing, setLanding] = useState<string | null>(first?.landing_product_id ?? null);
    const [picking, setPicking] = useState(false);
    const [maxUses, setMaxUses] = useState<number | null>(line?.kind === "batch" ? null : (first?.max_uses ?? null));
    const [once, setOnce] = useState(first?.once_per_phone ?? true);
    const [endsOn, setEndsOn] = useState(first?.ends_at ? lastDay(first.ends_at) : "");
    const [askLoss, setAskLoss] = useState(false);
    const [askDelete, setAskDelete] = useState(false);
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
    const busy = create.isPending || update.isPending;
    const ready =
        giveOk(give) &&
        (kind !== "link" || label.trim() !== "") &&
        (line !== null || kind !== "code" || (CODE_PATTERN.test(code) && !taken)) &&
        (line !== null || kind !== "batch" || (count !== null && count >= 2 && count <= BATCH_MAX && (code === "" || code.length <= 20)));

    const pickKind = (next: Kind) => {
        setKind(next);
        // Only a link or a creator's code is useful when it opens nothing: it counts.
        if (next !== "link" && !theirs && give.kind === "none") setGive({ kind: "percent", value: 10 });
    };

    const save = (confirmLoss: boolean) => {
        const onError = (error: unknown) => {
            const why = offerSaveRefusal(error);
            setAskLoss(why === "below_cost" && !confirmLoss);
            if (why === "below_cost" && !confirmLoss) return;
            if (why === "duplicate") setRefused(code);
            toast({ title: t(why === "duplicate" ? "offers.cd.taken" : why === "cost_missing" ? "offers.cd.costMissing" : "offers.cd.saveFailed"), variant: "error" });
        };
        const offer = offerForGive(give, offers, t);
        const limits = { endsAt: endsOn ? dayEnd(endsOn) : null, maxUses: kind === "batch" ? 1 : maxUses };
        if (first) {
            update.mutate(
                {
                    line: { batchId: first.batch_id, id: first.id },
                    change: { label: label.trim() || null, landing_product_id: landing, ends_at: limits.endsAt, max_uses: limits.maxUses, once_per_phone: once },
                    offer: JSON.stringify(give) === JSON.stringify(asIs) ? undefined : offer,
                    confirmLoss,
                },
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
        const list = kind === "code" ? [code] : kind === "link" ? [randomCode()] : randomCodes(count ?? 0, code);
        create.mutate(
            {
                codes: { codes: list, kind: kind === "link" ? "link" : "code", label: kind === "code" ? null : label.trim() || null, batch: kind === "batch", landingProductId: kind === "batch" ? null : landing, ...limits, oncePerPhone: once },
                offer,
                partner: partner ? { id: partner.id } : null,
                confirmLoss,
            },
            {
                onSuccess: (saved) => {
                    setAskLoss(false);
                    setMade(saved);
                },
                onError,
            },
        );
    };

    const another = () => {
        setMade(null);
        setCode("");
        setLabel("");
    };

    if (askLoss) return <LossDialog lossPerUnit={null} busy={busy} onConfirm={() => save(true)} onCancel={() => setAskLoss(false)} />;
    if (askDelete && line && first)
        return (
            <DeleteDialog
                name={lineName(line)}
                body={t(`offers.cd.del.${line.kind}`)}
                offers={offersLeftBehind(line.codes, codes, offers)}
                busy={remove.isPending}
                onCancel={() => setAskDelete(false)}
                onConfirm={(offerIds) =>
                    remove.mutate(
                        { line: { batchId: first.batch_id, id: first.id }, offerIds },
                        {
                            onSuccess: (stayed) => {
                                toast({ title: t("offers.cd.deleted"), description: stayed > 0 ? t("offers.cd.del.offerStays") : undefined, variant: "success" });
                                onClose();
                            },
                            onError: (error) => {
                                setAskDelete(false);
                                // 23503: an order came in with it since the page loaded.
                                toast({ title: t("code" in error && error.code === "23503" ? "offers.cd.deleteUsed" : "offers.cd.saveFailed"), variant: "error" });
                            },
                        },
                    )
                }
            />
        );

    const shownCode = made ? made[0] : line ? lineName(line) : kind === "code" ? code : kind === "link" ? label : `${code ? `${code}-` : ""}7KX2MP`;
    const coupon = (
        <Coupon face={faceOf(draft)} code={shownCode}>
            {partner && (
                <span className="truncate text-left text-sm font-bold text-foreground" dir="auto">
                    {partner.name}
                </span>
            )}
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
            <DialogContent className={made ? "md:max-w-lg" : "md:max-w-[1040px]"} data-testid={line ? "offer-edit-code" : "offer-new-code"}>
                <DialogHeader>
                    <DialogTitle dir="auto">{made ? t("offers.cd.n.done") : line ? t("offers.pt.n.editTitle", { name: lineName(line) }) : partner ? t("offers.cd.n.for", { name: partner.name }) : t("offers.cd.n.title")}</DialogTitle>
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
                            {line && kind !== "code" && (
                                <Labelled label={t(kind === "link" ? "offers.cd.n.linkName" : "offers.cd.n.batchName")}>
                                    <input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} className={FIELD} dir="auto" data-testid="offer-code-label" />
                                </Labelled>
                            )}
                            {!line && (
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
                            )}
                            <Part title={t("offers.cd.n.gives")}>
                                <GiveFields give={give} onChange={setGive} offers={keyOffers} allowNone={kind === "link" || theirs} />
                            </Part>
                            {(kind === "link" || (kind === "code" && (theirs || line))) && (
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
                                            <NumberField value={maxUses} onChange={(v) => setMaxUses(v ? Math.min(v, 100_000) : null)} placeholder={t("offers.cd.n.noMax")} testId="offer-code-max" />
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
                        <aside className="flex flex-col gap-4 rounded-[24px] bg-[var(--background-soft)] p-4 md:self-start">
                            {coupon}
                            {/* A creator's code without their terms (they need the money permission) has no true figure. */}
                            {(partner || !theirs) && <DealFigures offer={draft} commission={partner ? { kind: partner.commission_kind, value: partner.commission_value } : null} productId={landing} />}
                        </aside>
                    </div>
                )}
                <DialogFooter className="sticky bottom-0 z-10 mt-4 gap-2 bg-[var(--card-bg)] dark:bg-[#1A1A1A]">
                    {line && line.stat.orders === 0 && line.stat.used === 0 && (
                        <button type="button" onClick={() => setAskDelete(true)} disabled={busy} className={TRASH_BTN} data-testid="offer-code-delete">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            {t("offers.cd.delete")}
                        </button>
                    )}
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
                            <button type="button" onClick={() => save(false)} disabled={!ready || busy} className={SOLID_BTN} data-testid="offer-code-save">
                                {line ? t("offers.pt.n.update") : kind === "batch" ? t("offers.cd.n.saveMany", { n: count ?? 0 }) : t("offers.cd.n.save")}
                            </button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
