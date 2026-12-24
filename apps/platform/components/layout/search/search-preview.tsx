"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, MapPin, MessageCircle, Pencil, Plus, User } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { lineQuantityText } from "@scheniders/shared";
import { governorateLabel } from "@scheniders/shared/governorates";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import { useLanguage } from "@/components/providers/language-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { useStatusLabel } from "@/hooks/use-status-label";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { orderListTotal } from "@/lib/order-money";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { quickFindInside, type QuickFindEntry } from "@/lib/quick-find";
import { formatRelativeTime } from "@/lib/relative-time";
import { orderRepository } from "@/lib/repositories/order-repository";
import { cn, formatIQD, getBaseOrderId } from "@/lib/utils";
import type { NewOrderCustomer } from "@/store/use-order-store";
import type { Order } from "@/types/order";
import { formatStockCount } from "@/types/product";
import { DISPLAY, DISPLAY_VARIABLES } from "./display-font";
import { initialOf, ORDER_ROAD, personField, placeField, roadStep, statusField, type Field } from "./search-look";
import { ProductPhoto, SearchStatusBadge } from "./search-result-row";
import { stockShown, type SearchResult, type SearchRow } from "./search-rows";

/** What the preview's buttons can do. One this person may not use is left out. */
export interface PreviewActions {
    go: (href: string) => void;
    openRow: () => void;
    openEntry: (entry: QuickFindEntry) => void;
    newOrderFor?: (customer: NewOrderCustomer) => void;
    canEditProducts: boolean;
}

const LINES = 3;

/**
 * More about the highlighted row, beside the list. Everything here came with
 * the search itself, so moving through the rows costs no request. Only an order
 * opened earlier is read again (that one order), as its status may have changed.
 */
export function SearchPreview({ row, places, actions }: { row: SearchRow; places: readonly QuickFindEntry[]; actions: PreviewActions }) {
    return (
        <div key={row.key} className={cn(DISPLAY_VARIABLES, "animate-fade-in flex min-h-full flex-col")}>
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

/** The flat colour at the top of a preview, with its big number or name. */
function Sky({ field, className, children }: { field: Field; className?: string; children: ReactNode }) {
    return <div className={cn("relative overflow-hidden rounded-[22px] p-5", className)} style={{ background: field.sky, color: field.ink }}>{children}</div>;
}

/** An amount with its digits big and «د.ع» small beside them. */
function BigMoney({ amount, className }: { amount: number; className?: string }) {
    const text = formatIQD(amount);
    const digits = text.match(/[-−]?\d[\d,.]*/)?.[0] ?? text;
    return (
        <p className={cn(DISPLAY, "flex items-baseline gap-1.5 leading-none", className)} aria-label={text}>
            <bdi>{digits}</bdi>
            <bdi className="text-[0.4em] opacity-80">{text.replace(digits, "").trim()}</bdi>
        </p>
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
                "inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold",
                main ? "basis-full bg-[#1d1715] text-white dark:bg-white dark:text-[#1d1715]" : "bg-background text-foreground hover:bg-(--card-border)",
            )}
        >
            {Icon && <Icon className="h-4 w-4 shrink-0" />}
            <bdi className="truncate">{children}</bdi>
        </button>
    );
}

const Buttons = ({ children }: { children: ReactNode }) => <div className="sticky bottom-0 mt-auto flex flex-wrap gap-2 bg-(--card-bg) px-1 pb-1 pt-4">{children}</div>;

function PhoneLine({ phone, className }: { phone: string; className?: string }) {
    const { t } = useLanguage();
    const copy = () => {
        navigator.clipboard.writeText(phone).then(
            () => toast.success(t("search.phoneCopied")),
            () => toast.error(t("orders.toast.copyFailed")),
        );
    };
    return (
        <button type="button" onClick={copy} title={t("customers.row.copyPhone")} className={cn("inline-flex items-center gap-1.5 text-sm font-medium", className)}>
            <span className="tabular-nums">{formatPhoneGrouped(phone)}</span>
            <Copy className="h-3.5 w-3.5 opacity-70" aria-label={t("customers.row.copyPhone")} />
        </button>
    );
}

/** Where the order is on its way: a dot for each stop, the one it stands at in gold. */
function OrderRoad({ order, field }: { order: Order; field: Field }) {
    const statusLabel = useStatusLabel();
    const step = order.is_return ? null : roadStep(order.status);
    if (step === null) return null;
    return (
        <ol className="isolate mt-5 grid grid-cols-4" aria-label={statusLabel(order.status)}>
            {ORDER_ROAD.map((status, i) => {
                const here = i === step;
                return (
                    <li key={status} className="relative flex flex-col items-center gap-1.5 text-center">
                        {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-[8px] h-1 w-full bg-current", i > step && "opacity-25")} />}
                        <span
                            aria-hidden
                            className={cn("relative z-10 h-5 w-5 rounded-full border-[3px]", here && "scale-125")}
                            style={{
                                borderColor: field.sky,
                                background: here ? field.mark : i < step ? field.ink : `color-mix(in srgb, ${field.ink} 25%, ${field.sky})`,
                            }}
                        />
                        {/* The stop it stands at says the order's own status, which may be finer than the stop. */}
                        <span className={cn("text-[11px] leading-tight", here ? "font-bold" : "opacity-70")} style={here ? { color: field.mark } : undefined}>
                            <bdi>{statusLabel(here ? order.status : status)}</bdi>
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

function OrderPreview({ found, recent, actions }: { found: Order; recent: boolean; actions: PreviewActions }) {
    const { t, language } = useLanguage();
    const statusLabel = useStatusLabel();
    const [now] = useState(() => new Date());
    const { data } = useQuery({
        queryKey: orderKeys.detail(found.id),
        queryFn: () => orderRepository.findById(found.id),
        enabled: recent,
        staleTime: 15_000,
    });
    const order = (recent && data) || found;
    // Until the fresh copy is here, an order opened earlier does not claim a status.
    const known = !recent || Boolean(data);
    const field = statusField(known && !order.is_return ? order.status : "");
    const items = order.items ?? [];
    const place = [order.governorate_code && governorateLabel(order.governorate_code, language), order.city, order.address_details]
        .filter((part, i, all) => part && all.indexOf(part) === i)
        .join("، ");
    return (
        <>
            <Sky field={field}>
                <div className="flex items-center gap-2 text-xs font-semibold">
                    {known && (
                        <span className="inline-flex items-center gap-1.5 text-sm">
                            <OrderStatusIcon status={order.status} isReturn={order.is_return} className="h-4 w-4" />
                            <bdi>{statusLabel(order.status, order.is_return)}</bdi>
                        </span>
                    )}
                    {known && <OrderPlacementBadge order={order} />}
                    <span className="ms-auto shrink-0 opacity-80"><bdi>{formatRelativeTime(new Date(order.created_at), now, language)}</bdi></span>
                </div>
                <BigMoney amount={orderListTotal(order)} className="mt-4 text-[60px]" />
                {known && <OrderRoad order={order} field={field} />}
            </Sky>
            <div className="px-3 pt-4">
                <div className="flex items-baseline gap-2">
                    <p className="min-w-0 truncate text-lg font-bold text-foreground"><bdi>{order.customer_name}</bdi></p>
                    <span className="ms-auto shrink-0 text-xs font-medium text-muted tabular-nums">#{getBaseOrderId(order.order_id)}</span>
                </div>
                <PhoneLine phone={order.phone} className="text-muted hover:text-foreground" />
                {place && (
                    <p className="mt-0.5 flex items-start gap-1.5 text-sm text-muted">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <bdi className="line-clamp-1">{place}</bdi>
                    </p>
                )}
                <ul className="mt-4 space-y-2.5">
                    {items.slice(0, LINES).map((item, i) => (
                        <li key={i} className="flex items-center gap-3">
                            <ProductPhoto size={44} src={item.image_url} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-foreground"><bdi>{item.name}</bdi></span>
                                <span className="block truncate text-xs text-muted"><bdi>{[lineQuantityText(item, language), item.variant_name].filter(Boolean).join(" · ")}</bdi></span>
                            </span>
                            <span className="shrink-0 text-sm font-medium text-foreground tabular-nums">{formatIQD(item.price)}</span>
                        </li>
                    ))}
                </ul>
                {items.length > LINES && <p className="mt-2 text-xs text-muted"><bdi>{t("search.moreItems", { count: items.length - LINES })}</bdi></p>}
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
    const field = personField(result.id);
    const { newOrderFor } = actions;
    return (
        <>
            <Sky field={field} className="min-h-44">
                <span
                    aria-hidden
                    className={cn(DISPLAY, "pointer-events-none absolute -bottom-14 -right-10 flex h-48 w-48 items-center justify-center rounded-full pb-3 pr-3 text-8xl leading-none")}
                    style={{ background: `color-mix(in srgb, ${field.ink} 14%, ${field.sky})`, color: field.mark }}
                >
                    {initialOf(result.title)}
                </span>
                <p className={cn(DISPLAY, "relative line-clamp-2 max-w-[70%] text-4xl leading-tight")}><bdi>{result.title}</bdi></p>
                <PhoneLine phone={result.id} className="relative mt-1" />
                {!recent && <p className="relative mt-6 text-sm font-bold" style={{ color: field.mark }}><bdi>{result.meta}</bdi></p>}
            </Sky>
            {!recent && (
                <div className="px-3 pt-4">
                    <p className="text-xs font-medium text-muted"><bdi>{t("search.lastOrders")}</bdi></p>
                    <ul className="mt-1">
                        {result.orders.slice(0, LINES).map((order) => (
                            <li key={order.id}>
                                <button
                                    type="button"
                                    onClick={() => actions.go(`/orders?order=${order.id}`)}
                                    className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 text-xs hover:bg-background"
                                >
                                    <ProductPhoto size={36} src={order.items?.find((item) => item.image_url)?.image_url} />
                                    <span className="flex min-w-0 flex-col items-start gap-0.5">
                                        <SearchStatusBadge order={order} />
                                        <span className="truncate text-muted"><bdi>{formatRelativeTime(new Date(order.created_at), now, language)}</bdi></span>
                                    </span>
                                    <span className="ms-auto shrink-0 text-sm font-bold text-foreground tabular-nums">{formatIQD(orderListTotal(order))}</span>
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
    // A count seen earlier may be old.
    const stock = recent ? null : stockShown(product);
    return (
        <>
            {product.image_url ? (
                <ThumbImg size={400} src={product.image_url} alt="" className="h-64 w-full rounded-[22px] bg-background object-cover" />
            ) : (
                <ProductPhoto size={256} className="!w-full" />
            )}
            <div className="px-3 pt-4">
                <p className="line-clamp-2 text-lg font-bold text-foreground"><bdi>{product.name}</bdi></p>
                <BigMoney amount={product.price} className="mt-3 text-[46px] text-foreground" />
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {stock !== null && (
                        <span className={cn("rounded-full px-3 py-1", stock > 0 ? "bg-background text-foreground" : "bg-[#d91f36] text-white")}>
                            <bdi>{t("search.available")}: {formatStockCount(stock)}</bdi>
                        </span>
                    )}
                    {!recent && product.is_visible === false && (
                        <span className="rounded-full bg-background px-3 py-1 text-foreground"><bdi>{t("products.hiddenInStore")}</bdi></span>
                    )}
                </div>
            </div>
            <Buttons>
                <PreviewButton main onClick={() => actions.go(result.href)}>{t("search.open")}</PreviewButton>
                {actions.canEditProducts && <PreviewButton icon={Pencil} onClick={() => actions.go(`/products/${product.id}/edit`)}>{t("common.edit")}</PreviewButton>}
            </Buttons>
        </>
    );
}

/** A page or an action has nothing to list, so it gets the whole field: its name big, its picture bigger. */
function PlacePreview({ entry, places, actions }: { entry: QuickFindEntry; places: readonly QuickFindEntry[]; actions: PreviewActions }) {
    const { t } = useLanguage();
    const field = placeField(entry);
    const inside = quickFindInside(entry, places);
    const Icon = entry.icon;
    const phone = entry.command?.do === "orderFor" ? entry.command.phone : null;
    return (
        <Sky field={field} className="flex flex-1 flex-col p-6">
            <span aria-hidden className="pointer-events-none absolute -bottom-12 -right-12 opacity-15"><Icon className="h-72 w-72 stroke-[1.25]" /></span>
            {entry.parent && <p className="relative text-sm font-semibold opacity-80"><bdi>{t(entry.parent)}</bdi></p>}
            {phone ? (
                <>
                    <p className={cn(DISPLAY, "relative text-3xl leading-tight")}><bdi>{t("orders.newOrder")}</bdi></p>
                    <p className={cn(DISPLAY, "relative mt-2 text-[48px] leading-none tracking-tight tabular-nums")} style={{ color: field.mark }}>{formatPhoneGrouped(phone)}</p>
                </>
            ) : (
                <p className={cn(DISPLAY, "relative text-[56px] leading-[1.15]")}><bdi>{t(entry.label, entry.labelVars)}</bdi></p>
            )}
            {inside.length > 0 && (
                <div className="relative mt-6 flex flex-wrap gap-2">
                    {inside.map((place) => (
                        <button
                            key={place.id}
                            type="button"
                            onClick={() => actions.openEntry(place)}
                            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold"
                            style={{ background: `color-mix(in srgb, ${field.ink} 16%, ${field.sky})` }}
                        >
                            <place.icon className="h-3.5 w-3.5 shrink-0" />
                            <bdi>{t(place.label)}</bdi>
                        </button>
                    ))}
                </div>
            )}
            <button
                type="button"
                onClick={actions.openRow}
                className="relative mt-auto h-12 self-start rounded-2xl px-8 text-base font-bold"
                style={{ background: field.ink, color: field.sky }}
            >
                <bdi>{t("search.open")}</bdi>
            </button>
        </Sky>
    );
}
