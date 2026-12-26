"use client";

import { Package, Pencil, Plus, Search, StickyNote } from "lucide-react";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { describedByError, FieldError } from "@/components/orders/create-order/field-error";
import { FillMark } from "@/components/orders/create-order/fill-effect";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import type { CreateOrderMoney } from "@/components/orders/create-order/use-create-order-money";
import { LineFloor } from "@/components/orders/order-window/line-floor";
import { OrderSection } from "@/components/mobile/orders/open-order/parts";
import { PhoneStepper } from "@/components/mobile/shell/phone-stepper";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { useLinePhoto } from "@/hooks/use-product-photos";
import { useQuickAdd, type QuickAddOffer } from "@/hooks/use-quick-add";
import { orderItemLabel } from "@/lib/orders/item-label";
import { cn } from "@/lib/utils";
import type { OrderItem } from "@/types/order";
import { NewOrderLineSheet } from "./new-order-line-sheet";

/** Tiles beside each other: what sold most lately, enough for most orders without opening the list. */
const TILES = 10;

/** What is sold: the shop's usual products as photos, one tap each, then the order's lines. */
export function NewOrderProducts({ m, money }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const { t, orderType, takePricing, formData, errors, setShowProductPicker, joinedAt } = m;
    const items = formData.items;
    const [openLine, setOpenLine] = useState<number | null>(null);
    const browse = () => setShowProductPicker(true);
    const offers = useQuickAdd({ items, onAdd: (line) => money.addLines([line]), onQuantity: money.setQuantity, onBrowse: browse, limit: TILES, fill: true });
    // Stock handed out for free has no price to show.
    const priced = orderType !== "take" || takePricing === "set";

    return (
        <OrderSection
            className="px-0 pb-4"
            title={<span className="ps-5">{t("orders.create.products")}</span>}
            aside={
                <button type="button" onClick={browse} className="me-4 flex h-11 shrink-0 items-center gap-2 rounded-full bg-foreground/[0.06] px-4 text-[15px] font-bold text-foreground active:scale-[0.97]" data-testid="phone-order-browse">
                    <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                    {t("phone.newOrder.allProducts")}
                </button>
            }
        >
            {offers.length > 0 && (
                <ul className="scrollbar-hide flex gap-2.5 overflow-x-auto overscroll-x-contain px-4 pb-1" data-testid="phone-order-usual">
                    {offers.map((offer) => <UsualProduct key={offer.product.id} offer={offer} />)}
                </ul>
            )}

            <div className="relative isolate mx-3 mt-2">
                {items.length === 0 ? (
                    <button
                        type="button"
                        onClick={browse}
                        data-error={errors.items ? true : undefined}
                        {...describedByError("items", errors.items)}
                        className={cn("flex min-h-[76px] w-full flex-col items-center justify-center gap-1 rounded-[22px] border-2 border-dashed px-4 py-3 text-[16px] font-bold active:bg-foreground/[0.04]", errors.items ? "border-red-400 text-red-700 dark:text-red-300" : "border-foreground/15 text-[var(--foreground-muted)]")}
                    >
                        <span className="flex items-center gap-2"><Package className="h-5 w-5" aria-hidden="true" />{t("phone.newOrder.addFirst")}</span>
                        <FieldError field="items" error={errors.items} className="text-[14px] font-semibold" />
                    </button>
                ) : (
                    <ul data-fill-target className="divide-y divide-[var(--card-border)]" data-testid="phone-order-lines">
                        {items.map((item, index) => (
                            <LineRow key={index} item={item} floor={money.floors[index] ?? null} priced={priced} joined={joinedAt === index} onOpen={() => setOpenLine(index)} onQuantity={(quantity) => (quantity > 0 ? money.setQuantity(index, quantity) : money.removeLine(index))} />
                        ))}
                    </ul>
                )}
                <FillMark field="items" />
            </div>
            <NewOrderLineSheet m={m} money={money} index={openLine} priced={priced} onClose={() => setOpenLine(null)} />
        </OrderSection>
    );
}

function UsualProduct({ offer: { product, label, inOrder, sized, add } }: { offer: QuickAddOffer }) {
    const amount = useLineAmount();
    return (
        <li className="w-[104px] shrink-0">
            <button type="button" onClick={add} aria-haspopup={sized ? "dialog" : undefined} className="block w-full touch-manipulation text-start active:scale-[0.97]">
                <span className="relative block">
                    {product.image_url
                        ? <ThumbImg src={product.image_url} size={104} alt="" decoding="async" className="h-[104px] w-[104px] rounded-[22px] bg-foreground/[0.06] object-cover" />
                        : <span className="grid h-[104px] w-[104px] place-items-center rounded-[22px] bg-foreground/[0.06] text-[34px] font-bold text-[var(--foreground-muted)]">{label.charAt(0)}</span>}
                    <span className={cn("absolute bottom-1.5 end-1.5 grid h-8 min-w-8 place-items-center rounded-full px-1.5 text-[15px] font-extrabold tabular-nums shadow-[0_1px_4px_rgba(0,0,0,0.25)]", inOrder > 0 ? "bg-[#1d1715] text-white" : "bg-white text-[#1d1715]")}>
                        {inOrder > 0 ? `×${inOrder}` : <Plus className="h-[18px] w-[18px]" aria-hidden="true" />}
                    </span>
                </span>
                <span dir="auto" className="text-page-side mt-1.5 line-clamp-2 text-[14px] font-bold leading-tight text-foreground">{label}</span>
                <bdi className="mt-0.5 block truncate text-[13px] font-semibold tabular-nums text-[var(--foreground-muted)]">{amount.productPrice(product)}</bdi>
            </button>
        </li>
    );
}

interface LineRowProps {
    item: OrderItem;
    /** «آخر سعر» of it. */
    floor: number | null;
    priced: boolean;
    /** It just joined a line that was there already. */
    joined: boolean;
    onOpen: () => void;
    onQuantity: (quantity: number) => void;
}

/** One line: a tap opens everything about it (price, new or open box, a note), the buttons at its end change how many. */
function LineRow({ item, floor, priced, joined, onOpen, onQuantity }: LineRowProps) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const photo = useLinePhoto(item);
    const label = orderItemLabel(item);
    return (
        <li className="relative flex gap-3 px-1 py-3" data-order-line="">
            {photo.src
                ? <ThumbImg src={photo.src} onError={photo.onError} size={64} alt="" decoding="async" className="h-16 w-16 shrink-0 rounded-[18px] bg-foreground/[0.06] object-cover" />
                : <span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-[18px] bg-foreground/[0.06] text-[var(--foreground-muted)]"><Package className="h-6 w-6" /></span>}
            <div className="min-w-0 flex-1">
                {/* The button covers the row; the stepper lies over it. */}
                <button type="button" onClick={onOpen} aria-label={t("phone.newOrder.changeLine", { name: label })} className="block w-full text-start after:absolute after:inset-0 after:rounded-[22px] active:after:bg-foreground/[0.04]">
                    <span dir="auto" className="text-page-side line-clamp-2 text-[16px] font-bold leading-snug text-foreground">{label}</span>
                </button>
                {(item.is_open_box || joined || item.note?.trim()) && (
                    <p className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-bold">
                        {item.is_open_box && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">{t("orders.create.openBox")}</span>}
                        {joined && <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-green-800 dark:bg-green-500/15 dark:text-green-300" data-testid="line-joined">{t("manyItems.joined")}</span>}
                        {item.note?.trim() && <span className="flex min-w-0 max-w-full items-center gap-1 text-amber-800 dark:text-amber-300" data-testid="line-note"><StickyNote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><bdi className="truncate">{item.note.trim()}</bdi></span>}
                    </p>
                )}
                <div className="flex min-h-11 items-center justify-between gap-2">
                    <span className="min-w-0 leading-tight">
                        {priced && <bdi className="flex items-center gap-1.5 text-[15px] font-bold tabular-nums text-foreground"><span className="truncate">{amount.price(item)}</span><Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" /></bdi>}
                        {priced && <span className="block truncate text-[13px]"><LineFloor line={item} floor={floor} /></span>}
                    </span>
                    <PhoneStepper
                        className="relative z-[1]"
                        value={amount.stepper(item)}
                        last={item.quantity <= 1}
                        onLess={() => onQuantity(item.quantity - 1)}
                        onMore={() => onQuantity(item.quantity + 1)}
                        labels={{ less: t("orderWindow.items.less"), more: t("orderWindow.items.more"), remove: t("orderDetail.deleteItem") }}
                        data-testid="line-quantity"
                    />
                </div>
            </div>
        </li>
    );
}
