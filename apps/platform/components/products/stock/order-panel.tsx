"use client";

import { useState } from "react";
import { Copy, Loader2, Send } from "lucide-react";
import { productSoldBy } from "@scheniders/shared";
import { FIELD, PRIMARY_BTN, QUIET_BTN } from "@/components/offers/offers-ui";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSupplierOrder } from "@/hooks/use-supplier-order";
import { useTenant } from "@/hooks/use-tenant";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { purchaseOrderErrorKey } from "@/lib/po-error-message";
import { piecesOf, supplierMessage, type BuyRow, type MessageLine } from "@/lib/products/buy-plan";
import { arrivalDay, dayAfter, type OrderOnTheWay } from "@/lib/products/on-the-way";
import { formatIQD } from "@/lib/utils";
import { QuantityStepper } from "./quantity-stepper";
import { useStockWords } from "./use-stock-words";

export interface PanelLine {
    row: BuyRow;
    pieces: readonly number[];
    costs: readonly (number | null)[];
}

interface OrderPanelProps {
    lines: readonly PanelLine[];
    /** Empty for products that have no supplier yet: the name is typed here. */
    supplierName: string;
    supplierPhone: string;
    leadDays: number;
    /** Suppliers the shop already buys from, to pick instead of typing. */
    knownSuppliers: ReadonlyArray<{ name: string; phone: string }>;
    /** The one draft a supplier can have: a new order joins it. */
    draftOf: (supplier: string) => OrderOnTheWay | undefined;
    now: number;
    canSeeCost: boolean;
    onSaved: () => void;
}

const LABEL = "mb-1.5 block text-left text-sm font-semibold text-foreground";

/** The order as the supplier gets it: who, when, the message itself, and one button that saves and sends it. */
export function OrderPanel({ lines, supplierName, supplierPhone, leadDays, knownSuppliers, draftOf, now, canSeeCost, onSaved }: OrderPanelProps) {
    const { t, language } = useLanguage();
    const words = useStockWords();
    const { data: tenant } = useTenant();
    const save = useSupplierOrder();
    const [name, setName] = useState(supplierName);
    const [phone, setPhone] = useState(supplierPhone);
    const [days, setDays] = useState(leadDays);
    const [note, setNote] = useState("");

    const asked = lines.filter((l) => piecesOf(l.pieces) > 0);
    const supplier = name.trim();
    const draft = supplier ? draftOf(supplier) : undefined;
    const total = asked.reduce((sum, l) => sum + l.pieces.reduce((n, x, i) => n + x * (l.costs[i] ?? 0), 0), 0);
    const uncosted = asked.find((l) => l.pieces.some((n, i) => n > 0 && l.costs[i] === null));
    const arrives = dayAfter(now, days);

    const messageLines: MessageLine[] = [
        ...(draft?.products ?? []).map((p) => ({ name: p.name, amount: words.count(p, p.pieces), pieces: p.pieces, byAmount: productSoldBy(p) !== null, sizes: p.sizes })),
        ...asked.map((l) => ({
            name: l.row.product.name,
            amount: words.count(l.row.product, piecesOf(l.pieces)),
            pieces: piecesOf(l.pieces),
            byAmount: productSoldBy(l.row.product) !== null,
            sizes: l.row.units.flatMap((u, i) => (u.name ? [{ name: u.name, pieces: l.pieces[i] ?? 0 }] : [])),
        })),
    ];
    const message = supplierMessage(messageLines, {
        hello: supplier ? t("stockTab.order.hello", { name: supplier }) : t("stockTab.order.helloPlain"),
        total: (n) => t("stockTab.order.sum", { pieces: t("stockTab.pieces", { count: n }) }),
        note: note.trim(),
        shop: tenant?.business_name ?? "",
    });

    // The first thing still missing, said on the button's own line.
    const missing = !canSeeCost
        ? t("stockTab.order.noCostAccess")
        : asked.length === 0
          ? t("stockTab.order.needLines")
          : uncosted
            ? t("stockTab.order.needCost", { name: uncosted.row.product.name })
            : supplier === ""
              ? t("stockTab.order.needName")
              : null;

    // The saved order empties this supplier's list, so this panel is gone before the
    // answer is: `mutate`'s own callbacks die with it, the promise does not.
    const submit = (send: boolean) =>
        void save
            .mutateAsync({
                order: {
                    supplierName: supplier,
                    supplierContact: phone.trim() || null,
                    expectedDate: arrives,
                    notes: note.trim() || null,
                    lines: asked.flatMap((l) =>
                        l.row.units.flatMap((u, i) => {
                            const quantityOrdered = l.pieces[i] ?? 0;
                            const unitCost = l.costs[i];
                            return quantityOrdered > 0 && unitCost !== null ? [{ productId: l.row.product.id, variantId: u.variantId, quantityOrdered, unitCost }] : [];
                        }),
                    ),
                },
                send,
                leadDays: days,
                unlinked: asked.filter((l) => !l.row.supplier).map((l) => l.row.product.id),
            })
            .then(
                ({ number, sent }) => {
                    if (sent) toast.success(t("stockTab.order.sent", { number }));
                    else if (send) toast.warning(t("stockTab.order.notSent", { number }));
                    else toast.success(t("stockTab.order.kept", { number }));
                    if (send) openWhatsAppChat(phone, message, t);
                    onSaved();
                },
                (err: unknown) => toast.error(t("stockTab.order.failed", { message: t(purchaseOrderErrorKey(err)) })),
            );

    const copy = () =>
        navigator.clipboard.writeText(message).then(
            () => toast.success(t("stockTab.order.copied")),
            () => toast.error(t("stockTab.order.copyFailed")),
        );

    return (
        <aside className="sticky top-4 rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5" data-testid="stock-order-panel">
            <h2 className="text-lg font-bold text-foreground">{t("stockTab.order.panel")}</h2>
            <div className="mt-4 flex flex-col gap-4">
                {supplierName === "" && (
                    <div>
                        <label className={LABEL} htmlFor="stock-supplier">
                            {t("stockTab.order.supplier")}
                        </label>
                        <input id="stock-supplier" dir="auto" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
                        {knownSuppliers.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {knownSuppliers.map((s) => (
                                    <button
                                        key={s.name}
                                        type="button"
                                        onClick={() => {
                                            setName(s.name);
                                            setPhone(s.phone);
                                        }}
                                        className="rounded-full border border-[var(--card-border)] px-3 py-1 text-xs font-semibold text-foreground hover:border-[var(--ink)] dark:hover:border-white/50"
                                    >
                                        <bdi>{s.name}</bdi>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
                <div>
                    <label className={LABEL} htmlFor="stock-supplier-phone">
                        {t("stockTab.order.phone")}
                    </label>
                    <input id="stock-supplier-phone" inputMode="tel" value={phone} placeholder="0770 000 0000" onChange={(e) => setPhone(e.target.value)} className={`${FIELD} tabular-nums`} />
                </div>
                <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 text-left text-sm">
                        <span className="block font-semibold text-foreground">{t("stockTab.order.arrives")}</span>
                        <span className="block text-muted">{arrivalDay(arrives, now, language)}</span>
                    </span>
                    <QuantityStepper small value={days} label={t("stockTab.order.arrives")} onChange={(n) => setDays(Math.min(n, 120))} />
                </div>
                <input dir="auto" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("stockTab.order.note")} aria-label={t("stockTab.order.note")} className={FIELD} />

                <div>
                    <span className="mb-1.5 flex items-center justify-between text-sm font-semibold text-foreground">
                        {t("stockTab.order.message")}
                        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted hover:text-foreground">
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                            {t("stockTab.order.copy")}
                        </button>
                    </span>
                    <p dir="auto" className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-[#d9fdd3] px-4 py-3 text-sm leading-relaxed text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]" data-testid="stock-order-message">
                        {message}
                    </p>
                </div>
                {draft && (
                    <p dir="auto" className="text-left text-sm text-muted">
                        {t("stockTab.order.withDraft", { number: draft.number })}
                    </p>
                )}

                {canSeeCost && (
                    <div className="flex items-baseline justify-between border-t border-[var(--card-border)] pt-4">
                        <span className="text-sm font-semibold text-foreground">{t(draft ? "stockTab.order.totalNew" : "stockTab.order.total")}</span>
                        <span className="text-2xl font-bold tabular-nums text-foreground [font-family:var(--font-fermi-digits),inherit]">{formatIQD(total)}</span>
                    </div>
                )}
                {missing && (
                    <p dir="auto" className="text-left text-sm font-semibold text-[#C81E32] dark:text-[#F87171]" data-testid="stock-order-missing">
                        {missing}
                    </p>
                )}
                <button type="button" disabled={missing !== null || save.isPending} onClick={() => submit(true)} className={PRIMARY_BTN} data-testid="stock-order-send">
                    {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                    {t("stockTab.order.send")}
                </button>
                <button type="button" disabled={missing !== null || save.isPending} onClick={() => submit(false)} className={QUIET_BTN}>
                    {t("stockTab.order.keep")}
                </button>
            </div>
        </aside>
    );
}
