"use client";

import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useState, useEffect, useId, useMemo, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { motion, AnimatePresence } from "framer-motion";
import {
    Search,
    X,
    Package,
    Users,
    ShoppingBag,
    Phone,
    User,
    Hash,
    MoreHorizontal,
    Settings as SettingsIcon,
    LogOut,
    ChevronRight,
    Loader2,
    Menu,
    RotateCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatIQD, getBaseOrderId } from "@/lib/utils";
import { orderListTotal } from "@/lib/order-money";
import { useDebounce } from "@/hooks/use-debounce";
import { useServerOrderSearch } from "@/hooks/use-server-order-search";
import { useProductNameSearch } from "@/hooks/use-product-name-search";
import { useQuickFind } from "@/hooks/use-quick-find";
import { useStatusLabel } from "@/hooks/use-status-label";
import { matchQuickFind, quickFindStart, type QuickFindEntry } from "@/lib/quick-find";
import { foldDigits, MAX_SEARCH_RESULTS } from "@/lib/order-server-search";
import { formatPhoneGrouped, normalizePhoneForSearch } from "@/lib/order-utils";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import type { Order } from "@/types/order";
import { QuickFindRow } from "./quick-find-row";
import { ThemeToggle } from "./theme-toggle";
import { NavAccentPicker } from "./nav-accent-picker";
import { LanguageToggle } from "./language-toggle";
import { ChatTrigger } from "@/components/chat/chat-trigger";
import { SupportTrigger } from "@/components/support/support-trigger";
import { HelperTrigger } from "@/components/helper/helper-trigger";
import { ChangeRequestButton } from "@/components/support/change-request-button";
import { NotificationsDropdown } from "./notifications-dropdown";
import { MerchantCodeBadge } from "./merchant-code-badge";
import { TrialChip } from "@/components/billing/trial-chip";
import { DemoStoreChip } from "./demo-store-chip";
import { useHeadroom } from "@/hooks/use-headroom";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@scheniders/ui/dropdown-menu";
import { HEADER_ACTION_CLASS } from "./header-action-button";
import { OrderStatusIcon } from "@/lib/order-status-icons";

type SearchCategory = "all" | "orders" | "customers" | "products";

const MAX_RESULTS = 8;

interface SearchResult {
    type: "order" | "customer" | "product";
    id: string;
    title: string;
    subtitle: string;
    meta?: string;
    href: string;
    /** Order results: its status, shown as a badge. */
    status?: Order["status"];
    isReturn?: boolean;
    /** Order results: archived or trashed orders are labelled, not hidden. */
    placementOrder?: Pick<Order, "is_archived" | "deleted_at">;
}

/** One line of the results list, in the order it is shown and walked with the arrows. */
type Row = {
    key: string;
    href: string;
    /** Right whatever the server answers: a place named by what was typed. */
    sure: boolean;
} & ({ entry: QuickFindEntry } | { result: SearchResult });

const entryRow = (entry: QuickFindEntry, sure: boolean): Row => ({ key: entry.id, href: entry.href, sure, entry });
const resultRow = (result: SearchResult): Row => ({ key: `${result.type}-${result.id}`, href: result.href, sure: false, result });

export function GlobalSearch({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
    const router = useRouter();
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState<SearchCategory>("all");
    const [isOpen, setIsOpen] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const categories = [
        { id: "all" as const, label: t("common.all") },
        { id: "orders" as const, label: t("nav.orders"), icon: Package },
        { id: "customers" as const, label: t("nav.customers"), icon: Users },
        { id: "products" as const, label: t("nav.products"), icon: ShoppingBag },
    ];

    // Everything here comes from the server. The top bar is rendered by the root
    // layout, above the routes that mount the order book, so there is no loaded
    // window to read — and the window was one day by default, so a customer who
    // last ordered yesterday was not found.
    //
    // Orders: a server lookup over the whole book, every date and status.
    // Customers: the people on those same matches. With "All" the order rows
    // come first and fill the list once there are MAX_RESULTS of them, so the
    // first MAX_RESULTS matches hold every customer that can still show; the
    // Customers tab looks wider so one customer's many orders do not crowd out
    // the rest.
    const debouncedQuery = useDebounce(query, 250);
    const searchOrders = category === "all" || category === "orders";
    const searchCustomers = category === "all" || category === "customers";
    const searchProducts = category === "all" || category === "products";
    const orderSearch = useServerOrderSearch(
        searchOrders || searchCustomers ? debouncedQuery : "",
        { limit: category === "customers" ? MAX_SEARCH_RESULTS : MAX_RESULTS },
    );
    // Products: the catalogue by name, which is what the products page the
    // result links to searches.
    const productSearch = useProductNameSearch(searchProducts ? debouncedQuery : "", MAX_RESULTS);

    const results = useMemo<SearchResult[]>(() => {
        if (!query.trim()) return [];
        const searchResults: SearchResult[] = [];
        const lowerQuery = query.toLowerCase();
        const phoneQuery = normalizePhoneForSearch(foldDigits(query));

        if (searchOrders) {
            for (const order of orderSearch.orders) {
                searchResults.push({
                    type: "order",
                    id: order.id,
                    title: `#${getBaseOrderId(order.order_id)} - ${order.customer_name ?? ""}`,
                    subtitle: formatPhoneGrouped(order.phone),
                    // What the customer pays, delivery included, as the order card lists it.
                    meta: formatIQD(orderListTotal(order)),
                    // The orders page honours ?search= and ranks the exact order
                    // number first, without touching its date filter.
                    href: `/orders?search=${encodeURIComponent(order.order_id)}`,
                    status: order.status,
                    isReturn: order.is_return,
                    placementOrder: order,
                });
            }
        }

        // Customers (unique by phone), from the matched orders. An order can
        // match on its number alone; its customer is only listed when the name
        // or phone is what matched, as before.
        if (searchCustomers) {
            const matches = orderSearch.orders;
            const seenPhones = new Set<string>();
            matches.forEach((order) => {
                if (seenPhones.has(order.phone)) return;

                const matchesPhone = phoneQuery.length >= 4 && normalizePhoneForSearch(order.phone).includes(phoneQuery);
                const matchesName = (order.customer_name ?? "").toLowerCase().includes(lowerQuery);

                if (matchesPhone || matchesName) {
                    seenPhones.add(order.phone);
                    const customerOrders = matches.filter((o) => o.phone === order.phone);
                    searchResults.push({
                        type: "customer",
                        id: order.phone,
                        title: order.customer_name,
                        subtitle: formatPhoneGrouped(order.phone),
                        meta: t("search.customerOrders", { count: customerOrders.length }),
                        href: `/customers?search=${order.phone}`,
                    });
                }
            });
        }

        // Products. The previous term's matches are held while the next loads;
        // only those that still match the text on screen are shown.
        if (searchProducts) {
            const seenProducts = new Set<string>();
            for (const product of productSearch.products) {
                const key = product.name.toLowerCase();
                if (seenProducts.has(key) || !key.includes(lowerQuery)) continue;
                seenProducts.add(key);
                searchResults.push({
                    type: "product",
                    id: product.id,
                    title: product.name,
                    subtitle: formatIQD(product.price),
                    href: `/products?search=${encodeURIComponent(product.name)}`,
                });
            }
        }

        return searchResults.slice(0, MAX_RESULTS);
    }, [query, searchOrders, searchCustomers, searchProducts, orderSearch.orders, productSearch.products, t]);

    // Actions, pages and settings: in the browser already, so they show at once.
    // The ones named by what was typed stand above the orders; those that only
    // share a keyword with it go under them.
    const places = useQuickFind();
    const typed = query.trim();
    const rows = useMemo<Row[]>(() => {
        if (!typed) return quickFindStart(places).map((entry) => entryRow(entry, true));
        const found = category === "all" ? matchQuickFind(typed, places, t) : [];
        return [
            ...found.filter((m) => m.strong).map((m) => entryRow(m.entry, true)),
            ...results.map(resultRow),
            ...found.filter((m) => !m.strong).map((m) => entryRow(m.entry, false)),
        ];
    }, [typed, places, category, t, results]);

    // The highlighted row. Kept by its key, so rows arriving from the server do
    // not move it; anything typed since puts it back on the first row.
    const listId = useId();
    const [picked, setPicked] = useState<{ query: string; key: string } | null>(null);
    const pickedIndex = picked && picked.query === query ? rows.findIndex((row) => row.key === picked.key) : -1;
    const activeIndex = pickedIndex >= 0 ? pickedIndex : 0;
    const activeRow = rows[activeIndex];
    const pick = (row: Row) => {
        if (activeRow?.key !== row.key || pickedIndex < 0) setPicked({ query, key: row.key });
    };

    // The orders on screen can still be the previous term's while this one loads.
    const loading = typed !== "" && (query !== debouncedQuery || orderSearch.pending || productSearch.pending);

    // Close on click outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => { onOpenChange?.(isOpen); }, [isOpen, onOpenChange]);

    // Keyboard shortcuts
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if ((event.metaKey || event.ctrlKey) && event.key === "k") {
                event.preventDefault();
                inputRef.current?.focus();
                setIsOpen(true);
            }
            if (event.key === "Escape") {
                setIsOpen(false);
                inputRef.current?.blur();
            }
        }

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, []);

    const openRow = (row: Row) => {
        router.push(row.href);
        setIsOpen(false);
        setQuery("");
        enterFor.current = null;
        inputRef.current?.blur();
    };

    // Enter pressed before the answer came (a number typed or scanned in one
    // go): remembered for that text, and it opens the first row when it lands.
    const enterFor = useRef<string | null>(null);
    useEffect(() => {
        if (enterFor.current === null || loading) return;
        const answered = enterFor.current === query && isOpen;
        enterFor.current = null;
        if (answered && activeRow) openRow(activeRow);
    });

    const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        // Enter also ends an input method's own word choice; that one is not ours.
        if (event.nativeEvent.isComposing) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (rows.length === 0) return;
            event.preventDefault();
            setIsOpen(true);
            const step = event.key === "ArrowDown" ? 1 : -1;
            const next = rows[(activeIndex + step + rows.length) % rows.length];
            setPicked({ query, key: next.key });
            document.getElementById(`${listId}-${next.key}`)?.scrollIntoView({ block: "nearest" });
        } else if (event.key === "Enter" && isOpen) {
            event.preventDefault();
            if (activeRow && (!loading || pickedIndex >= 0 || activeRow.sure)) openRow(activeRow);
            else if (loading) enterFor.current = query;
        }
    };

    const getResultIcon = (type: SearchResult["type"]) => {
        switch (type) {
            case "order": return Hash;
            case "customer": return User;
            case "product": return ShoppingBag;
        }
    };

    const getResultColor = (type: SearchResult["type"]) => {
        switch (type) {
            case "order": return "bg-[var(--pastel-yellow)] text-amber-900";
            case "customer": return "bg-[var(--pastel-green)] text-green-900";
            case "product": return "bg-[var(--pastel-mint)] text-teal-900";
        }
    };

    return (
        <div ref={containerRef} className="relative w-full max-w-2xl">
            {/* Search Bar */}
            <div className={cn(
                "flex items-center gap-3 max-xl:gap-2 bg-(--card-bg) rounded-full border border-(--card-border) px-4 max-xl:px-2.5 py-2.5 transition-all",
                isOpen && "ring-2 ring-(--pastel-yellow) border-transparent shadow-lg"
            )}>
                {/* Search Icon */}
                <div className="w-8 h-8 rounded-full bg-(--ink) flex items-center justify-center shrink-0">
                    <Search className="w-4 h-4 text-white" />
                </div>

                {/* Input */}
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleInputKeyDown}
                    role="combobox"
                    aria-label={t("search.placeholder")}
                    aria-expanded={isOpen && rows.length > 0}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={isOpen && activeRow ? `${listId}-${activeRow.key}` : undefined}
                    autoComplete="off"
                    placeholder={t("search.placeholder")}
                    // w-0 + flex-1: the input takes the space left over. Its intrinsic width
                    // would otherwise set the bar's minimum and, at 1280px, push the bar
                    // under the header actions.
                    className="flex-1 w-0 min-w-0 bg-transparent text-foreground placeholder:text-[var(--foreground-muted)] outline-none! text-sm"
                />

                {/* Clear Button */}
                {query && (
                    <button
                        onClick={() => {
                            setQuery("");
                            inputRef.current?.focus();
                        }}
                        className="p-1 hover:bg-background rounded-full transition-colors"
                    >
                        <X className="w-4 h-4 text-muted" />
                    </button>
                )}

            </div>

            {/* Search Results Dropdown */}
            <AnimatePresence>
                {isOpen && (typed || rows.length > 0) && (
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-full left-0 right-0 mt-2 bg-(--card-bg) rounded-2xl border border-(--card-border) shadow-xl overflow-hidden"
                        style={{ zIndex: "var(--z-header-overlay)" }}
                    >
                        {/* Where to search: in the results box, not the bar, so the bar is all
                            typing space even with the sidebar open (critic r18, Ali's yes 26 Nov). */}
                        {typed ? <div className="flex items-center gap-1 px-4 pt-3 pb-2 border-b border-(--card-border)" data-search-scopes>
                            <span className="text-xs text-muted font-medium me-1">{t("search.in")}</span>
                            {categories.map((cat) => (
                                <button
                                    key={cat.id}
                                    type="button"
                                    aria-pressed={category === cat.id}
                                    onClick={() => {
                                        setCategory(cat.id);
                                        inputRef.current?.focus();
                                    }}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full text-xs font-medium transition-all",
                                        category === cat.id
                                            ? "bg-(--ink) text-white"
                                            : "bg-background text-muted hover:text-foreground border border-(--card-border)"
                                    )}
                                >
                                    {cat.label}
                                </button>
                            ))}
                        </div> : (
                            <p className="px-4 pt-3 text-xs font-medium text-muted-foreground"><bdi>{t("search.goTo")}</bdi></p>
                        )}
                        {rows.length > 0 && (
                            <div id={listId} role="listbox" aria-label={t("search.placeholder")} className="max-h-[60vh] overflow-y-auto py-2">
                                {rows.map((row, index) => {
                                    const active = index === activeIndex;
                                    const rowProps = {
                                        id: `${listId}-${row.key}`,
                                        onClick: () => openRow(row),
                                        // Not onMouseEnter: a list that scrolls under a resting mouse must not steal the row.
                                        onMouseMove: () => pick(row),
                                    };
                                    if ("entry" in row) return <QuickFindRow key={row.key} entry={row.entry} active={active} {...rowProps} />;
                                    const { result } = row;
                                    const Icon = getResultIcon(result.type);
                                    return (
                                        <button
                                            key={row.key}
                                            type="button"
                                            role="option"
                                            aria-selected={active}
                                            tabIndex={-1}
                                            {...rowProps}
                                            className={cn("w-full flex items-center gap-3 px-4 py-3 text-left", active && "bg-background")}
                                        >
                                            <div className={cn(
                                                "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                                                getResultColor(result.type)
                                            )}>
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-semibold text-foreground truncate">
                                                    {result.title}
                                                </p>
                                                <p className="text-sm text-muted truncate flex items-center gap-2">
                                                    {result.type !== "product" && <Phone className="w-3 h-3" />}
                                                    {result.subtitle}
                                                    {result.status && (
                                                        <span className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold", getStatusBadgeStyle(result.status))}>
                                                            <OrderStatusIcon status={result.status} isReturn={result.isReturn} className="h-2.5 w-2.5" />
                                                            {statusLabel(result.status, result.isReturn)}
                                                        </span>
                                                    )}
                                                    {result.placementOrder && <OrderPlacementBadge order={result.placementOrder} />}
                                                </p>
                                            </div>
                                            {result.meta && (
                                                <span className="text-sm font-medium text-foreground">
                                                    {result.meta}
                                                </span>
                                            )}
                                            <ChevronRight className={cn("w-4 h-4 text-muted-foreground", !active && "opacity-0")} />
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        {/* Under any pages found: what became of the orders, customers and products. */}
                        {!typed || results.length > 0 ? null : orderSearch.failure ? (
                            <div className="py-8 text-center">
                                <p className="text-rose-600 text-sm">
                                    <bdi>{t(orderSearch.failure === "network" ? "orders.ui.searchFailedOffline" : "orders.ui.searchFailedServer")}</bdi>
                                </p>
                                <button
                                    type="button"
                                    onClick={orderSearch.retry}
                                    className="mt-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-foreground hover:bg-[var(--background)]"
                                >
                                    <RotateCw className="w-3.5 h-3.5" aria-hidden /> {t("orders.ui.tryAgain")}
                                </button>
                            </div>
                        ) : loading ? (
                            <div className="py-8 text-center" aria-busy="true">
                                <Loader2 className="w-6 h-6 text-muted mx-auto mb-2 animate-spin" />
                            </div>
                        ) : !rows.some((row) => row.sure) ? (
                            <div className="py-8 text-center">
                                <Search className="w-8 h-8 text-muted mx-auto mb-2" />
                                <p className="text-muted text-sm">{t("search.noResults")} «<bdi>{query}</bdi>»</p>
                            </div>
                        ) : null}

                        {/* Keyboard Hint */}
                        <div className="px-4 py-2 bg-background border-t border-(--card-border) flex items-center justify-between text-xs text-muted">
                            {/* One isolated phrase per hint, key inside it: in Arabic it reads «اضغط ↵ للاختيار» from the right. */}
                            <KeyHint text={t("search.hint.select")} keyLabel="↵" />
                            <KeyHint text={t("search.hint.close")} keyLabel="esc" />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/** A hint sentence with its key drawn as a key cap, kept as one phrase so its words stay in order. */
function KeyHint({ text, keyLabel }: { text: string; keyLabel: string }) {
    const [before, ...rest] = text.split(keyLabel);
    return (
        <bdi>
            {before}
            {rest.length > 0 && (
                <kbd className="px-1.5 py-0.5 bg-(--card-bg) rounded border border-(--card-border) font-mono mx-1">{keyLabel}</kbd>
            )}
            {rest.join(keyLabel)}
        </bdi>
    );
}

/** The phone top bar's title: the shop, so the bar says where you are and not a number. */
function PhoneShopName() {
    const { name } = useTenantBrand();
    return <span className="max-w-[46vw] truncate ps-1 text-lg font-bold text-foreground"><bdi>{name ?? ""}</bdi></span>;
}

interface TopBarProps {
    onMenuClick?: () => void;
    isMobile?: boolean;
}

export function TopBar({ onMenuClick, isMobile }: TopBarProps) {
    const { user, profile, signOut } = useAuth();
    const { t } = useLanguage();
    const router = useRouter();
    const pathname = usePathname() ?? "";
    // Phones reach every page through the menu. The phone Orders page has its
    // own bar with its own menu button, so it doesn't get a second one. To keep
    // the bar on one line at 360px, the phone gaps are a little tighter and the
    // trial chip and store number show less there (desktop is unchanged).
    const showMenuButton = isMobile && !!onMenuClick && !pathname.startsWith("/orders");

    const [scrolled, setScrolled] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const anyOverlayOpen = searchOpen || notifOpen;
    const { hidden } = useHeadroom({ locked: anyOverlayOpen, disabled: isMobile });

    useEffect(() => {
        if (typeof window === "undefined") return;
        let ticking = false;
        const onScroll = () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => {
                ticking = false;
                setScrolled(window.scrollY > 0);
            });
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    return (
        <header className="app-header backdrop-blur-md backdrop-saturate-150" data-scrolled={scrolled} data-hidden={hidden}>
            {/* Header Content */}
            {/* "topbar" container: the store-number side sizes itself to the bar, not the window (change-request-button). */}
            <div className="@container/topbar relative flex items-center justify-between gap-2 md:gap-6 w-full px-4 md:px-6 py-3 md:py-4">
                {/* Left: merchant code badge */}
                <div className="flex items-center w-auto md:flex-1 md:min-w-fit">
                    {showMenuButton && (
                        <button
                            type="button"
                            onClick={onMenuClick}
                            data-guide="nav-menu"
                            aria-label={t("nav.openMenu")}
                            title={t("nav.openMenu")}
                            className={cn(HEADER_ACTION_CLASS, "mr-1.5 shrink-0")}
                        >
                            <Menu className="h-5 w-5" aria-hidden="true" />
                        </button>
                    )}
                    {/* A phone shows the shop's name here; its number lives in More. `contents` keeps the computer's layout as it was. */}
                    {isMobile && <PhoneShopName />}
                    <div className="contents max-md:hidden">
                        <MerchantCodeBadge />
                    </div>
                    {/* Desktop only, right of the store number (Ali, 22 Nov). */}
                    <div className="ml-2 hidden shrink-0 md:block">
                        <ChangeRequestButton />
                    </div>
                    <TrialChip />
                    <DemoStoreChip />
                </div>

                {/* Global Search Centered - Hidden on mobile */}
                {/* Grows three times as fast as the sides, so the bar keeps room to type in once the actions take their width. */}
                <div className="hidden md:flex flex-[3] justify-center w-full max-w-2xl mx-auto">
                    <GlobalSearch onOpenChange={setSearchOpen} />
                </div>

                {/* Right Side Actions: never narrower than its buttons, or at 1280px they
                    overflow leftwards over the search bar (justify-end pushes them left). */}
                <div className="flex items-center justify-end gap-2 md:flex-1 md:min-w-fit">
                    {/* Desktop Actions - Hidden on mobile */}
                    <div className="hidden md:flex items-center gap-2">
                        {/* Chat (who is online lives inside it) · Notifications · Help.
                            The WhatsApp auto-send switch lives in the orders page «أدوات». */}
                        <ChatTrigger />
                        <NotificationsDropdown onOpenChange={setNotifOpen} ownsTitleBadge />
                        <SupportTrigger />
                        {/* Only in shops that have the helper. */}
                        <HelperTrigger />

                        {/* Overflow: Theme + Language */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button className={HEADER_ACTION_CLASS} title={t("header.more.title")} aria-label={t("header.more.title")}>
                                    <MoreHorizontal className="w-5 h-5" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" style={{ zIndex: "var(--z-header-overlay)" }} className="w-48">
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="flex items-center justify-between gap-3 cursor-pointer">
                                    <span className="text-sm">{t("header.more.theme")}</span>
                                    <ThemeToggle />
                                </DropdownMenuItem>
                                <NavAccentPicker />
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="flex items-center justify-between gap-3 cursor-pointer">
                                    <span className="text-sm">{t("header.more.language")}</span>
                                    <LanguageToggle />
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Account menu (replaces the duplicate Settings gear) */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    className="w-10 h-10 rounded-full bg-linear-to-br from-[#FBE38E] to-[#F4C7CF] flex items-center justify-center text-[#1E1E1E] font-bold text-sm hover:scale-105 transition-transform overflow-hidden shadow-sm"
                                    title={t("header.account")}
                                    aria-label={t("header.account")}
                                >
                                    {profile?.avatar_url ? (
                                        <ThumbImg size={36} src={profile.avatar_url} alt={profile.display_name || "User"} className="w-full h-full object-cover" />
                                    ) : (
                                        <span>{(profile?.display_name || user?.email || "U")?.charAt(0).toUpperCase()}</span>
                                    )}
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" style={{ zIndex: "var(--z-header-overlay)" }} className="w-48">
                                <DropdownMenuItem asChild className="cursor-pointer">
                                    <Link href="/settings" className="flex items-center gap-2">
                                        <SettingsIcon className="w-4 h-4" /> {t("nav.settings")}
                                    </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onSelect={async () => { await signOut(); router.push("/login"); }}
                                    className="flex items-center gap-2 text-rose-600 cursor-pointer"
                                >
                                    <LogOut className="w-4 h-4" /> {t("nav.logout")}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>

                    {/* Mobile-only actions — the desktop block above is hidden on mobile,
                        so without this chat + notifications are unreachable on phones. */}
                    <div className="flex md:hidden items-center gap-1.5">
                        <ChatTrigger />
                        <NotificationsDropdown onOpenChange={setNotifOpen} />
                        <SupportTrigger />
                    </div>
                </div>
            </div>
        </header>
    );
}
