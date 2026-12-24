"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, MapPin, MessageCircle, Pencil, Plus, ShoppingBag, User } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { governorateLabel } from "@scheniders/shared/governorates";
import { lineQuantityText } from "@scheniders/shared";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import { useLanguage } from "@/components/providers/language-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { orderListTotal } from "@/lib/order-money";
import { quickFindInside, type QuickFindEntry } from "@/lib/quick-find";
import { formatRelativeTime } from "@/lib/relative-time";
import { orderRepository } from "@/lib/repositories/order-repository";
import { cn, formatIQD, getBaseOrderId } from "@/lib/utils";
import type { NewOrderCustomer } from "@/store/use-order-store";
import type { Order } from "@/types/order";
import { formatStockCount, getAvailableStock } from "@/types/product";
import { SearchStatusBadge } from "./search-result-row";
import type { SearchResult, SearchRow } from "./search-rows";

/** What the preview's buttons can do. One this person may not use is left out. */
export interface PreviewActions {
    go: (href: string) => void;
    openEntry: (entry: QuickFindEntry) => void;
    newOrderFor?: (customer: NewOrderCustomer) => void;
    canEditProducts: boolean;
}

const LINES = 4;

/**
 * More about the highlighted row, beside the list. Everything here came with
 * the search itself, so moving through the rows costs no request. Only an order
 * opened earlier is read again (that one order), as its status may have changed.
 */
export function SearchPreview({ row, places, actions }: { row: SearchRow; places: readonly QuickFindEntry[]; actions: PreviewActions }) {
    return (
        <div key={row.key} className="animate-fade-in flex min-h-full flex-col p-5">
            {"entry" in row ? (
                <PlacePreview entry={row.entry} places={places} actions={actions} />
            ) : row.result.type === "order" ? (
                <OrderPreview found={row.result.order} recent={row.group === "recent"} actions={actions} />
            ) : row.result.type === "customer" ? (
                <CustomerPreview result={row.result} recent={row.group === "recent"} actions={actions} />
            ) : (
                <ProductPreview result={row.result} recent={row.group === "recent"} actions={actions} />
            )}
        </div>
    );
}

function PreviewButton({ icon: Icon, main = false, onClick, children }: {
    icon?: ComponentType<{ className?: string }>;
    main?: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold",
                main ? "bg-(--ink) text-white dark:bg-white dark:text-[#1E1E1E]" : "border border-(--card-border) bg-(--card-bg) text-foreground hover:bg-background",
            )}
        >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <bdi>{children}</bdi>
        </button>
    );
}

const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-auto flex flex-wrap gap-2 pt-4">{children}</div>;

function PhoneLine({ phone, shown }: { phone: string; shown: string }) {
    const { t } = useLanguage();
    const copy = () => {
        navigator.clipboard.writeText(phone).then(
            () => toast.success(t("search.phoneCopied")),
            () => toast.error(t("orders.toast.copyFailed")),
        );
    };
    return (
        <button type="button" onClick={copy} title={t("customers.row.copyPhone")} className="group inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
            <span className="tabular-nums">{shown}</span>
            <Copy className="h-3.5 w-3.5" aria-label={t("customers.row.copyPhone")} />
        </button>
    );
}

function OrderPreview({ found, recent, actions }: { found: Order; recent: boolean; actions: PreviewActions }) {
    const { t, language } = useLanguage();
    const [now] = useState(() => new Date());
    const { data } = useQuery({
        queryKey: orderKeys.detail(found.id),
        queryFn: () => orderRepository.findById(found.id),
        enabled: recent,
        staleTime: 15_000,
    });
    const order = (recent && data) || found;
    const items = order.items ?? [];
    const place = [order.governorate_code && governorateLabel(order.governorate_code, language), order.city, order.address_details]
        .filter((part, i, all) => part && all.indexOf(part) === i)
        .join("، ");
    return (
        <>
            <div className="flex items-center gap-2 text-xs text-muted">
                <span className="font-semibold tabular-nums">#{getBaseOrderId(order.order_id)}</span>
                {/* Until the fresh copy is here, an order opened earlier does not claim a status. */}
                {(!recent || data) && <><SearchStatusBadge order={order} /><OrderPlacementBadge order={order} /></>}
                <span className="ms-auto shrink-0"><bdi>{formatRelativeTime(new Date(order.created_at), now, language)}</bdi></span>
            </div>
            <p className="mt-3 truncate text-lg font-bold text-foreground"><bdi>{order.customer_name}</bdi></p>
            <div><PhoneLine phone={order.phone} shown={order.phone} /></div>
            {place && (
                <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <bdi className="line-clamp-2">{place}</bdi>
                </p>
            )}
            <ul className="mt-4 space-y-2.5 border-t border-(--card-border) pt-4">
                {items.slice(0, LINES).map((item, i) => (
                    <li key={i} className="flex items-center gap-2.5">
                        <Photo src={item.image_url} />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground"><bdi>{item.name}</bdi></span>
                            <span className="block truncate text-xs text-muted"><bdi>{[lineQuantityText(item, language), item.variant_name].filter(Boolean).join(" · ")}</bdi></span>
                        </span>
                        <span className="shrink-0 text-xs text-muted tabular-nums">{formatIQD(item.price)}</span>
                    </li>
                ))}
            </ul>
            {items.length > LINES && <p className="mt-2 text-xs text-muted"><bdi>{t("search.moreItems", { count: items.length - LINES })}</bdi></p>}
            <div className="mt-4 flex items-baseline justify-between border-t border-(--card-border) pt-3">
                <span className="text-sm text-muted"><bdi>{t("orders.card.total")}</bdi></span>
                <span className="text-lg font-bold text-foreground tabular-nums">{formatIQD(orderListTotal(order))}</span>
            </div>
            <Buttons>
                <PreviewButton main onClick={() => actions.go(`/orders?order=${order.id}`)}>{t("search.openOrder")}</PreviewButton>
                <PreviewButton icon={MessageCircle} onClick={() => openWhatsAppChat(order.phone, "", t)}>{t("search.whatsapp")}</PreviewButton>
                <PreviewButton icon={User} onClick={() => actions.go(`/customers/${encodeURIComponent(order.phone)}`)}>{t("customers.drawer.profile")}</PreviewButton>
            </Buttons>
        </>
    );
}

function CustomerPreview({ result, recent, actions }: { result: Extract<SearchResult, { type: "customer" }>; recent: boolean; actions: PreviewActions }) {
    const { t, language } = useLanguage();
    const [now] = useState(() => new Date());
    const last = result.orders[0];
    const { newOrderFor } = actions;
    return (
        <>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--pastel-green)] text-green-900"><User className="h-6 w-6" /></span>
            <p className="mt-3 truncate text-lg font-bold text-foreground"><bdi>{result.title}</bdi></p>
            <div><PhoneLine phone={result.id} shown={result.subtitle} /></div>
            {!recent && (
                <div className="mt-4 border-t border-(--card-border) pt-4">
                    <p className="text-xs font-medium text-muted"><bdi>{t("search.lastOrders")}</bdi></p>
                    <ul className="mt-1.5">
                        {result.orders.slice(0, LINES).map((order) => (
                            <li key={order.id}>
                                <button
                                    type="button"
                                    onClick={() => actions.go(`/orders?order=${order.id}`)}
                                    className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-background"
                                >
                                    <SearchStatusBadge order={order} />
                                    <span className="truncate text-muted"><bdi>{formatRelativeTime(new Date(order.created_at), now, language)}</bdi></span>
                                    <span className="ms-auto shrink-0 font-semibold text-foreground tabular-nums">{formatIQD(orderListTotal(order))}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <Buttons>
                <PreviewButton main onClick={() => actions.go(`/customers/${encodeURIComponent(result.id)}`)}>{t("customers.drawer.profile")}</PreviewButton>
                {newOrderFor && (
                    <PreviewButton
                        icon={Plus}
                        onClick={() => newOrderFor({ phone: result.id, customer_name: last.customer_name, city: last.city, address_details: last.address_details })}
                    >
                        {t("search.newOrderForCustomer")}
                    </PreviewButton>
                )}
                <PreviewButton icon={MessageCircle} onClick={() => openWhatsAppChat(result.id, "", t)}>{t("search.whatsapp")}</PreviewButton>
            </Buttons>
        </>
    );
}

function ProductPreview({ result, recent, actions }: { result: Extract<SearchResult, { type: "product" }>; recent: boolean; actions: PreviewActions }) {
    const { t } = useLanguage();
    const { product } = result;
    const { stock_quantity, reserved_quantity = 0 } = product;
    // Sold by weight, the count is in steps, not pieces; and a count seen earlier may be old.
    const stock = stock_quantity === undefined || product.sell_unit || recent ? null : getAvailableStock({ stock_quantity, reserved_quantity });
    return (
        <>
            {product.image_url ? (
                <ThumbImg size={320} src={product.image_url} alt="" className="aspect-[4/3] w-full rounded-2xl bg-background object-cover" />
            ) : (
                <span className="flex aspect-[4/3] w-full items-center justify-center rounded-2xl bg-[var(--pastel-mint)] text-teal-900"><ShoppingBag className="h-10 w-10" /></span>
            )}
            <p className="mt-4 line-clamp-2 text-base font-bold text-foreground"><bdi>{product.name}</bdi></p>
            <p className="mt-1 text-lg font-bold text-foreground tabular-nums">{formatIQD(product.price)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                {stock !== null && (
                    <span className={cn("rounded-full border border-(--card-border) px-2.5 py-1 font-medium", stock <= 0 && "text-rose-600 dark:text-rose-300")}>
                        <bdi>{t("search.available")}: {formatStockCount(stock)}</bdi>
                    </span>
                )}
                {!recent && product.is_visible === false && (
                    <span className="rounded-full border border-(--card-border) px-2.5 py-1 font-medium"><bdi>{t("products.hiddenInStore")}</bdi></span>
                )}
            </div>
            <Buttons>
                <PreviewButton main onClick={() => actions.go(result.href)}>{t("search.open")}</PreviewButton>
                {actions.canEditProducts && <PreviewButton icon={Pencil} onClick={() => actions.go(`/products/${product.id}/edit`)}>{t("common.edit")}</PreviewButton>}
            </Buttons>
        </>
    );
}

function PlacePreview({ entry, places, actions }: { entry: QuickFindEntry; places: readonly QuickFindEntry[]; actions: PreviewActions }) {
    const { t } = useLanguage();
    const Icon = entry.icon;
    const inside = quickFindInside(entry, places);
    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <span className={cn(
                "flex h-16 w-16 items-center justify-center rounded-3xl",
                entry.kind === "action" ? "bg-(--ink) text-white dark:bg-white dark:text-[#1E1E1E]" : "border border-(--card-border) bg-(--card-bg) text-foreground",
            )}>
                <Icon className="h-7 w-7" />
            </span>
            <div>
                <p className="text-base font-bold text-foreground"><bdi>{t(entry.label, entry.labelVars)}</bdi></p>
                {entry.parent && <p className="mt-0.5 text-xs text-muted"><bdi>{t(entry.parent)}</bdi></p>}
            </div>
            {inside.length > 0 && (
                <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                    {inside.map((place) => (
                        <button
                            key={place.id}
                            type="button"
                            onClick={() => actions.openEntry(place)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-(--card-border) bg-(--card-bg) px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-background"
                        >
                            <place.icon className="h-3 w-3 shrink-0" />
                            <bdi>{t(place.label)}</bdi>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function Photo({ src }: { src?: string }) {
    if (src) return <ThumbImg size={36} src={src} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />;
    return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-muted"><ShoppingBag className="h-4 w-4" /></span>;
}
