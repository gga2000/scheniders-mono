"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, MapPin, MessageCircle, Pencil, Plus, ShoppingBag, User } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { lineQuantityText } from "@scheniders/shared";
import { governorateLabel } from "@scheniders/shared/governorates";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import { useLanguage } from "@/components/providers/language-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { useStatusLabel } from "@/hooks/use-status-label";
import { toast } from "@/hooks/use-toast";
import { savedName } from "@/lib/greeting-name";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { orderListTotal } from "@/lib/order-money";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { formatPhoneGrouped } from "@/lib/order-utils";
import type { QuickFindEntry } from "@/lib/quick-find";
import { formatRelativeTime } from "@/lib/relative-time";
import { orderRepository } from "@/lib/repositories/order-repository";
import { cn, formatCount, formatIQD, getBaseOrderId } from "@/lib/utils";
import type { NewOrderCustomer } from "@/store/use-order-store";
import type { Order } from "@/types/order";
import { formatStockCount } from "@/types/product";
import { DISPLAY, DISPLAY_VARIABLES } from "./display-font";
import { initialOf, ORDER_ROAD, personField, placeField, roadStep, statusField, UNKNOWN_FIELD, type Field } from "./search-look";
import { ProductPhoto, SearchStatusBadge } from "./search-result-row";
import { orderName, stockShown, type SearchResult, type SearchRow } from "./search-rows";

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
        // No fade between rows: with an arrow held down the pane would blink.
        <div key={row.key} className={cn(DISPLAY_VARIABLES, "flex min-h-0 flex-1 flex-col")}>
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
    return <div className={cn("relative overflow-hidden rounded-[22px] p-5 short:p-4", className)} style={{ background: field.sky, color: field.ink }}>{children}</div>;
}

/** What a preview shows above its buttons. It scrolls by itself when the window is too short for it, so the buttons stay in reach. */
const Body = ({ children }: { children: ReactNode }) => <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>;

/** An amount with its digits big and «د.ع» small beside them. A minus stays with the digits. */
function BigMoney({ amount, className }: { amount: number; className?: string }) {
    const { t } = useLanguage();
    const whole = Math.round(amount);
    return (
        <p className={cn(DISPLAY, "flex items-baseline gap-1.5 leading-none", className)}>
            <bdi>{whole < 0 && "−"}{formatCount(Math.abs(whole))}</bdi>
            <bdi className="text-[0.4em] opacity-80">{t("common.iqd")}</bdi>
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
                // A short window has no room for two rows of buttons: there they share one, each as wide as its words.
                "inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold short:basis-auto short:px-2.5",
                main ? "basis-full bg-[#1d1715] text-white dark:bg-white dark:text-[#1d1715]" : "bg-background text-foreground hover:bg-(--card-border)",
            )}
        >
            {Icon && <Icon className="h-4 w-4 shrink-0" />}
            <bdi className="truncate">{children}</bdi>
        </button>
    );
}

const Buttons = ({ children }: { children: ReactNode }) => <div className="flex shrink-0 flex-wrap gap-2 px-1 pb-1 pt-3">{children}</div>;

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
        <ol className="isolate mt-5 grid grid-cols-4 short:mt-3" aria-label={statusLabel(order.status)}>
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
                        {/* The stop it stands at says the order's own status, which may be finer than the stop.
                            Its gold is in the dot: words this small need the field's full ink to be read. */}
                        <span className={cn("text-xs leading-tight", here ? "font-bold" : "font-medium")}>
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
    // Until the fresh copy is here, an order opened earlier does not claim a status, in words or in colour.
    const known = !recent || Boolean(data);
    const field = !known ? UNKNOWN_FIELD : statusField(order.is_return ? "" : order.status);
    const items = order.items ?? [];
    const hasPhone = Boolean(order.phone?.trim());
    const place = [order.governorate_code && governorateLabel(order.governorate_code, language), order.city, order.address_details]
        .filter((part, i, all) => part && all.indexOf(part) === i)
        .join(language === "ar" ? "، " : ", ");
    return (
        <>
            <Body>
                <Sky field={field}>
                    <div className="flex items-center gap-2 text-xs font-semibold">
                        {known && (
                            <span className="inline-flex items-center gap-1.5 text-sm">
                                <OrderStatusIcon status={order.status} isReturn={order.is_return} className="h-4 w-4" />
                                <bdi>{statusLabel(order.status, order.is_return)}</bdi>
                            </span>
                        )}
                        {known && <OrderPlacementBadge order={order} />}
                        <span className="ms-auto shrink-0 font-medium"><bdi>{formatRelativeTime(new Date(order.created_at), now, language)}</bdi></span>
                    </div>
                    <BigMoney amount={orderListTotal(order)} className="mt-4 text-[60px] short:mt-3 short:text-[44px]" />
                    {known && <OrderRoad order={order} field={field} />}
                </Sky>
                <div className="px-3 pt-4 short:pt-3">
                    <div className="flex items-baseline gap-2">
                        <bdi className="min-w-0 truncate text-left text-lg font-bold text-foreground">{orderName(order, t)}</bdi>
                        <span className="ms-auto shrink-0 text-xs font-medium text-muted tabular-nums">#{getBaseOrderId(order.order_id)}</span>
                    </div>
                    {hasPhone && <PhoneLine phone={order.phone} className="text-muted hover:text-foreground" />}
                    {place && (
                        <p className="mt-0.5 flex items-start gap-1.5 text-sm text-muted">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <bdi className="line-clamp-2 min-w-0 text-left">{place}</bdi>
                        </p>
                    )}
                    <ul className="mt-4 space-y-2.5 short:mt-3">
                        {items.slice(0, LINES).map((item, i) => (
                            <li key={i} className="flex items-center gap-3">
                                <ProductPhoto size={44} src={item.image_url} />
                                <span className="min-w-0 flex-1">
                                    <bdi className="block truncate text-left text-sm font-semibold text-foreground">{item.name}</bdi>
                                    <bdi className="block truncate text-left text-xs text-muted">{[lineQuantityText(item, language), item.variant_name].filter(Boolean).join(" · ")}</bdi>
                                </span>
                                {/* The line's worth, as the order window lists it: two at 12,500 read 25,000. */}
                                <span className="shrink-0 text-sm font-medium text-foreground tabular-nums">{formatIQD(item.price * item.quantity)}</span>
                            </li>
                        ))}
                    </ul>
                    {items.length > LINES && <p className="mt-2 text-xs text-muted"><bdi>{t("search.moreItems", { count: items.length - LINES })}</bdi></p>}
                </div>
            </Body>
            <Buttons>
                <PreviewButton main onClick={() => actions.go(`/orders?order=${order.id}`)}>{t("search.openOrder")}</PreviewButton>
                {/* A sale at the till can have no phone: nobody to write to, no customer page to open. */}
                {hasPhone && <PreviewButton icon={MessageCircle} onClick={() => openWhatsAppChat(order.phone, "", t)}>{t("search.whatsapp")}</PreviewButton>}
                {hasPhone && <PreviewButton icon={User} onClick={() => actions.go(`/customers/${encodeURIComponent(order.phone)}`)}>{t("customers.drawer.profile")}</PreviewButton>}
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
            <Body>
                <Sky field={field} className="min-h-44 short:min-h-36">
                    <span
                        aria-hidden
                        className={cn(DISPLAY, "pointer-events-none absolute -bottom-14 -right-10 flex h-48 w-48 items-center justify-center rounded-full pb-3 pr-3 text-8xl leading-none")}
                        style={{ background: `color-mix(in srgb, ${field.ink} 14%, ${field.sky})`, color: field.mark }}
                    >
                        {initialOf(result.title)}
                    </span>
                    <bdi className={cn(DISPLAY, "relative line-clamp-2 max-w-[70%] text-left text-4xl leading-tight short:text-3xl")}>{result.title}</bdi>
                    <PhoneLine phone={result.id} className="relative mt-1" />
                    {/* In the field's own ink: its gold or red is too faint for words this size. */}
                    {!recent && <p className="relative mt-6 text-sm font-bold short:mt-4"><bdi>{result.meta}</bdi></p>}
                </Sky>
                {!recent && (
                    <div className="px-3 pt-4 short:pt-3">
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
            </Body>
            <Buttons>
                <PreviewButton main onClick={() => actions.go(`/customers/${encodeURIComponent(result.id)}`)}>{t("customers.drawer.profile")}</PreviewButton>
                {newOrderFor && (
                    <PreviewButton
                        icon={Plus}
                        onClick={() => newOrderFor({ phone: result.id, customer_name: savedName(last.customer_name) || undefined, city: last.city, address_details: last.address_details })}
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
    // A count seen earlier may be old, and so may the rest of what is said about it.
    const stock = recent ? null : stockShown(product);
    const chip = "rounded-full px-3 py-1 shadow-sm";
    return (
        <>
            <Body>
                {/* What is true of it today stands on the photo, so a long name never pushes it out of sight. */}
                <div className="relative h-64 overflow-hidden rounded-[22px] bg-[#e8cfa6] text-[#1d1715] short:h-36">
                    {product.image_url ? (
                        <ThumbImg size={400} src={product.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                        <span aria-hidden className="flex h-full w-full items-center justify-center"><ShoppingBag className="h-2/5 w-2/5 stroke-[1.25]" /></span>
                    )}
                    <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                        {stock !== null && (
                            <span className={cn(chip, stock > 0 ? "bg-white text-[#1d1715]" : "bg-[#d91f36] text-white")}>
                                <bdi>{t("search.available")}: {formatStockCount(stock)}</bdi>
                            </span>
                        )}
                        {!recent && product.is_archived && <span className={cn(chip, "bg-[#1d1715] text-white")}><bdi>{t("products.ed.status.archived")}</bdi></span>}
                        {!recent && !product.is_archived && product.is_visible === false && (
                            <span className={cn(chip, "bg-[#1d1715] text-white")}><bdi>{t("products.hiddenInStore")}</bdi></span>
                        )}
                    </div>
                </div>
                <div className="px-3 pt-4 short:pt-3">
                    <bdi className="line-clamp-2 text-left text-lg font-bold text-foreground">{product.name}</bdi>
                    <BigMoney amount={product.price} className="mt-3 text-[46px] text-foreground short:text-[38px]" />
                </div>
            </Body>
            <Buttons>
                <PreviewButton main onClick={() => actions.go(result.href)}>{t("search.open")}</PreviewButton>
                {/* A supply opens on its own page already. */}
                {actions.canEditProducts && !product.is_supply && (
                    <PreviewButton icon={Pencil} onClick={() => actions.go(`/products/${product.id}/edit`)}>{t("common.edit")}</PreviewButton>
                )}
            </Buttons>
        </>
    );
}

/** The pages inside a page, or the statuses under the orders. */
function placesInside(entry: QuickFindEntry, places: readonly QuickFindEntry[]): QuickFindEntry[] {
    if (entry.kind !== "page" || entry.parent) return [];
    return places.filter((e) => e.parent === entry.label && (e.kind === "page" || e.kind === "status"));
}

/** A page or an action has nothing to list, so it gets the whole field: its name big, its picture bigger. */
function PlacePreview({ entry, places, actions }: { entry: QuickFindEntry; places: readonly QuickFindEntry[]; actions: PreviewActions }) {
    const { t } = useLanguage();
    const field = placeField(entry);
    const inside = placesInside(entry, places);
    const Icon = entry.icon;
    const phone = entry.command?.do === "orderFor" ? entry.command.phone : null;
    // The theme and the language change where one stands: nothing opens.
    const switches = entry.command?.do === "theme" || entry.command?.do === "language";
    return (
        <Sky field={field} className="flex min-h-0 flex-1 flex-col p-6">
            <span aria-hidden className="pointer-events-none absolute -bottom-12 -right-12 opacity-15"><Icon className="h-72 w-72 stroke-[1.25]" /></span>
            {entry.parent && <p className="relative text-sm font-semibold"><bdi>{t(entry.parent)}</bdi></p>}
            {phone ? (
                <>
                    <p className={cn(DISPLAY, "relative text-3xl leading-tight")}><bdi>{t("orders.newOrder")}</bdi></p>
                    <p className={cn(DISPLAY, "relative mt-2 text-[48px] leading-none tracking-tight tabular-nums")} style={{ color: field.mark }}>{formatPhoneGrouped(phone)}</p>
                </>
            ) : (
                <p className={cn(DISPLAY, "relative text-[56px] leading-[1.15] short:text-[44px]")}><bdi>{t(entry.label, entry.labelVars)}</bdi></p>
            )}
            {inside.length > 0 && (
                <div className="relative mt-6 flex min-h-0 flex-wrap gap-2 overflow-y-auto short:mt-4">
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
                className="relative mt-auto h-12 shrink-0 self-start rounded-2xl px-8 text-base font-bold"
                style={{ background: field.ink, color: field.sky }}
            >
                <bdi>{t(switches ? "search.switch" : "search.open")}</bdi>
            </button>
        </Sky>
    );
}
