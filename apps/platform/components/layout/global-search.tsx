"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { AnimatePresence, motion, PresenceContext } from "framer-motion";
import { useTheme } from "next-themes";
import { normalizeIraqiMobile } from "@scheniders/shared";
import { EASE_OUT, MOTION } from "@scheniders/ui/motion";
import { Skeleton } from "@scheniders/ui/skeletons";
import {
    Search,
    X,
    MoreHorizontal,
    Settings as SettingsIcon,
    LogOut,
    Menu,
    RotateCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDebounce } from "@/hooks/use-debounce";
import { useServerOrderSearch } from "@/hooks/use-server-order-search";
import { useProductNameSearch } from "@/hooks/use-product-name-search";
import { useQuickFind } from "@/hooks/use-quick-find";
import { useXlWindow } from "@/hooks/use-phone-screen";
import { likelyMeant, otherLayout } from "@/lib/keyboard-layout";
import { matchQuickFind, orderForPhone, quickFindStart, type QuickFindEntry } from "@/lib/quick-find";
import { MAX_SEARCH_RESULTS, parseOrderSearchTerm } from "@/lib/order-server-search";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { useOrderStore, type NewOrderCustomer } from "@/store/use-order-store";
import { useSearchRecents } from "@/store/use-search-recents";
import { useSupportStore } from "@/store/use-support-store";
import { FermiName } from "./fermi-logo";
import { LazyPart, warmPart } from "./lazy-part";
import { QuickFindRow } from "./quick-find-row";
import { SearchResultRow } from "./search/search-result-row";
import { entryRow, foundResults, resultRow, type SearchCategory, type SearchGroup, type SearchRow } from "./search/search-rows";
import { useRowAim } from "./search/use-row-aim";
import { ThemeToggle } from "./theme-toggle";
import { NavAccentPicker } from "./nav-accent-picker";
import { LanguageToggle } from "./language-toggle";
import { GoalMiniHost } from "@/components/goals/goal-mini-host";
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

const MAX_RESULTS = 8;

/** The heading over each run of rows. */
const GROUP_LABEL: Readonly<Record<SearchGroup, string>> = {
    recent: "search.recent",
    goTo: "search.goTo",
    places: "search.places",
    orders: "nav.orders",
    customers: "nav.customers",
    products: "nav.products",
};

export function GlobalSearch({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
    const router = useRouter();
    const pathname = usePathname() ?? "";
    const { t, language, setLanguage } = useLanguage();
    const { resolvedTheme, setTheme } = useTheme();
    const { tenantId, user } = useAuth();
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState<SearchCategory>("all");
    const [isOpen, setIsOpen] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    // Room for the preview beside the list.
    const wide = useXlWindow() === true;

    const categories = [
        { id: "all" as const, label: t("common.all") },
        { id: "orders" as const, label: t("nav.orders") },
        { id: "customers" as const, label: t("nav.customers") },
        { id: "products" as const, label: t("nav.products") },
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
    const searchProducts = category === "all" || category === "products";
    const ordersLimit = category === "customers" ? MAX_SEARCH_RESULTS : MAX_RESULTS;
    const orderSearch = useServerOrderSearch(category !== "products" ? debouncedQuery : "", { limit: ordersLimit });
    // Products: the catalogue by name, which is what the products page the
    // result links to searches.
    const productSearch = useProductNameSearch(searchProducts ? debouncedQuery : "", MAX_RESULTS);

    const typed = query.trim();
    // What is on screen can still be the previous term's while this one loads.
    const loading = typed !== "" && (query !== debouncedQuery || orderSearch.pending || productSearch.pending);
    // A search that did not answer is said under the rows: "nothing found" would read as "no such order".
    const failure = typed === "" ? null : orderSearch.failure ?? productSearch.failure;
    const retrySearch = () => {
        if (orderSearch.failure) orderSearch.retry();
        if (productSearch.failure) productSearch.retry();
    };
    // Orders and customers are searched from two letters on; one letter looks among the products only.
    const tooShort = typed !== "" && category !== "products" && parseOrderSearchTerm(typed) === null;

    // The previous term's products are held while the next loads: until then
    // only those whose name still fits. Once it has answered, all of them: a
    // product is also found by its short name or its code, which its row does not show.
    const products = useMemo(
        () => (loading ? productSearch.products.filter((p) => p.name.toLowerCase().includes(typed.toLowerCase())) : productSearch.products),
        [loading, productSearch.products, typed],
    );
    const results = useMemo(
        () => foundResults({ query, orders: orderSearch.orders, ordersLimit, products, category, t, limit: MAX_RESULTS }),
        [query, orderSearch.orders, ordersLimit, products, category, t],
    );

    // Actions, pages, statuses and settings: in the browser already, so they show
    // at once. The ones named by what was typed stand above the orders; those that
    // only share a keyword with it go under them.
    const places = useQuickFind();
    const canCreateOrder = places.some((entry) => entry.id === "new-order");
    const recentsOwner = tenantId && user ? `${tenantId}:${user.id}` : null;
    const recents = useSearchRecents((s) => (recentsOwner !== null && s.owner === recentsOwner ? s.rows : NO_ROWS));
    const rows = useMemo<SearchRow[]>(() => {
        if (!typed) {
            return [
                ...recents.map((row): SearchRow => ({ ...row, key: `recent-${row.key}`, group: "recent", sure: true })),
                ...quickFindStart(places).map((entry) => entryRow(entry, "goTo", true)),
            ];
        }
        const found = category === "all" ? matchQuickFind(typed, places, t) : [];
        // A page typed with the keyboard on the other language.
        const turned = category === "all" && found.length === 0 && results.length === 0 ? otherLayout(typed) : null;
        const phone = category === "all" && canCreateOrder ? normalizeIraqiMobile(typed) : null;
        return [
            ...found.filter((m) => m.strong).map((m) => entryRow(m.entry, "places", true)),
            ...results.map(resultRow),
            ...found.filter((m) => !m.strong).map((m) => entryRow(m.entry, "places", false)),
            ...(turned && turned.length > 2 ? matchQuickFind(turned, places, t).map((m) => entryRow(m.entry, "places", false)) : []),
            ...(phone ? [entryRow(orderForPhone(phone, formatPhoneGrouped(phone)), "places", false)] : []),
        ];
    }, [typed, recents, places, canCreateOrder, category, t, results]);
    const meant = typed && !loading && !failure && rows.length === 0 ? likelyMeant(typed) : null;

    // The highlighted row. Kept by its key, so rows arriving from the server do
    // not move it; anything typed since puts it back on the first row.
    const listId = useId();
    const [picked, setPicked] = useState<{ query: string; key: string } | null>(null);
    const pickedIndex = picked && picked.query === query ? rows.findIndex((row) => row.key === picked.key) : -1;
    const activeIndex = pickedIndex >= 0 ? pickedIndex : 0;
    const activeRow = rows[activeIndex];
    const pick = (row: SearchRow) => {
        if (activeRow?.key !== row.key || pickedIndex < 0) setPicked({ query, key: row.key });
    };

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

    // Before the next paint: the top bar has to be back in place by the first letter typed.
    useLayoutEffect(() => { onOpenChange?.(isOpen); }, [isOpen, onOpenChange]);

    // The bar is on screen before its code is here (seconds, on weak internet). Whoever
    // is in it by then keeps what they typed, and it opens, as if the code had been waiting.
    useEffect(() => {
        const input = inputRef.current;
        if (!input || document.activeElement !== input) return;
        setQuery(input.value);
        setIsOpen(true);
    }, []);

    // Ctrl/⌘ K opens the search, by the key's place: on an Arabic layout the
    // same key types «ن». The advanced finances page has its own box on it.
    const hasOwnPalette = pathname.startsWith("/finances/advanced");
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if ((event.metaKey || event.ctrlKey) && event.code === "KeyK" && !hasOwnPalette) {
                event.preventDefault();
                // A window is open over the page: the search would open behind it, out of reach.
                if (inputRef.current?.closest('[aria-hidden="true"], [inert]')) return;
                // The bar hides while the page scrolls down: bringing it into view would throw the page back to its top.
                inputRef.current?.focus({ preventScroll: true });
                setIsOpen(true);
            }
            if (event.key === "Escape") {
                setIsOpen(false);
                inputRef.current?.blur();
            }
        }

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [hasOwnPalette]);

    // Enter pressed before the answer came (a number typed or scanned in one
    // go): remembered for that text, and it opens the first row when it lands.
    const enterFor = useRef<string | null>(null);

    const close = () => {
        setIsOpen(false);
        setQuery("");
        // The next search looks everywhere again, not only in the kind picked for this one.
        setCategory("all");
        enterFor.current = null;
        inputRef.current?.blur();
    };
    const go = (href: string) => {
        router.push(href);
        close();
    };
    const newOrderFor = (customer: NewOrderCustomer) => {
        useOrderStore.getState().requestNewOrderFor(customer);
        go("/orders?new=1");
    };
    const openEntry = ({ command, href }: QuickFindEntry) => {
        switch (command?.do) {
            case "theme": setTheme(resolvedTheme === "dark" ? "light" : "dark"); return close();
            case "language": setLanguage(language === "ar" ? "en" : "ar"); return close();
            case "help": useSupportStore.getState().open(); return close();
            case "orderFor": return newOrderFor({ phone: command.phone });
            // The days on screen stay as they are, as when the status is pressed on the page.
            case "status": useOrderStore.getState().requestOrdersDrill(command.status, { keepDates: true });
        }
        go(href);
    };
    const remember = (row: SearchRow | undefined) => {
        if (recentsOwner && row && "result" in row) useSearchRecents.getState().remember(recentsOwner, resultRow(row.result));
    };
    const openRow = (row: SearchRow) => {
        remember(row);
        if ("entry" in row) openEntry(row.entry);
        else go(row.result.href);
    };

    useEffect(() => {
        if (enterFor.current === null || loading) return;
        // With the orders unanswered, the first row on screen is not what was asked for.
        const answered = enterFor.current === query && isOpen && !orderSearch.failure;
        enterFor.current = null;
        if (answered && activeRow) openRow(activeRow);
    });

    const takeMeant = (text: string) => {
        setQuery(text);
        inputRef.current?.focus();
    };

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
            else if (meant) takeMeant(meant);
        }
    };

    const showsPreview = wide && (activeRow !== undefined || loading);
    const openPanel = isOpen && (typed !== "" || rows.length > 0);
    // Wide: the bar becomes the head of the window, so it moves there instead of jumping.
    const barRef = useRef<HTMLDivElement>(null);
    const inWindow = wide && openPanel;
    useGlide(barRef, inWindow);
    const scrimRef = useRef<HTMLDivElement>(null);
    useBarTop(scrimRef, openPanel);
    // The pointer may cross other rows on its way to the preview's buttons.
    const previewRef = useRef<HTMLDivElement>(null);
    const aim = useRowAim(previewRef);

    return (
        // Wide: the window is measured from the whole top bar, not from the search field, so the preview has room.
        <div ref={containerRef} className={cn("w-full max-w-2xl", !wide && "relative")}>
            <AnimatePresence>
                {openPanel && (
                    <motion.div
                        ref={scrimRef}
                        aria-hidden
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        // Leaving, it no longer catches the click meant for the page.
                        exit={{ opacity: 0, pointerEvents: "none", transition: { duration: MOTION.exit } }}
                        transition={{ duration: MOTION.base }}
                        onMouseDown={() => setIsOpen(false)}
                        // The page behind steps back. Fixed to the top bar (its glass holds fixed parts inside it),
                        // which is as wide as the page but for the sidebar's gutter in browsers that measure from the row.
                        // It ends with the window (useBarTop): reaching below it, it would give a short page a scrollbar.
                        className="fixed -top-[50vh] right-0 h-[calc(100dvh+50vh-var(--bar-top,0px))] bg-[#1d1715]/40"
                        style={{ zIndex: "var(--z-header-overlay)", left: "calc(-1 * var(--app-sidebar-gutter, 0px))" }}
                    />
                )}
            </AnimatePresence>

            {/* Keeps the bar's place while the bar is in the window. */}
            {inWindow && <div aria-hidden className="h-[54px]" />}
            {/* Search Bar */}
            <div
                ref={barRef}
                onPointerEnter={warmParts}
                className={cn(
                    // No fade of its own: inside the window it has no colour, and a fading one would show past the edges.
                    "@container/search flex items-center gap-3 rounded-full border px-4 transition-none! max-xl:gap-2 max-xl:px-2.5",
                    inWindow
                        ? cn("absolute inset-x-0 top-2 mx-auto h-[68px] border-transparent !px-6", WINDOW_WIDTH)
                        : "border-(--card-border) bg-(--card-bg) py-2.5",
                    isOpen && !inWindow && "relative shadow-lg",
                )}
                style={openPanel ? { zIndex: "calc(var(--z-header-overlay) + 2)" } : undefined}
            >
                {/* Search Icon */}
                <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white", isOpen ? "bg-[#d91f36]" : "bg-(--ink)")}>
                    <Search className="h-4 w-4" />
                </div>

                {/* Input */}
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setIsOpen(true);
                    }}
                    onFocus={() => {
                        warmParts();
                        setIsOpen(true);
                    }}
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
                    className={cn(
                        "w-0 min-w-0 flex-1 bg-transparent text-foreground caret-[#d91f36] outline-none! placeholder:text-[var(--foreground-muted)]",
                        inWindow ? "text-xl font-semibold placeholder:font-normal" : "text-sm",
                    )}
                />

                {/* Clear Button */}
                {query && (
                    <button
                        type="button"
                        onClick={() => {
                            setQuery("");
                            inputRef.current?.focus();
                        }}
                        aria-label={t("products.clearSearch")}
                        title={t("products.clearSearch")}
                        className="rounded-full p-1.5 transition-colors hover:bg-background"
                    >
                        <X className="h-4 w-4 text-muted" aria-hidden />
                    </button>
                )}
                {!query && !isOpen && !hasOwnPalette && <OpenKey />}
            </div>

            {/* The window */}
            <AnimatePresence>
                {openPanel && (
                    <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, transition: { duration: MOTION.exit } }}
                        transition={{ duration: MOTION.base, ease: EASE_OUT }}
                        className={cn(
                            "absolute origin-top overflow-hidden bg-(--card-bg) shadow-2xl shadow-black/25 dark:border dark:border-(--card-border)",
                            wide ? cn("inset-x-0 top-2 mx-auto rounded-[30px] pt-[68px]", WINDOW_WIDTH) : "left-0 right-0 top-full mt-2 rounded-3xl",
                        )}
                        style={{ zIndex: "calc(var(--z-header-overlay) + 1)" }}
                    >
                        {/* The marks that slide inside are not part of the window's leaving: it would wait for them for good. */}
                        <PresenceContext.Provider value={null}>
                        {/* Where to search: in the results box, not the bar, so the bar is all
                            typing space even with the sidebar open (critic r18, Ali's yes 26 Nov). */}
                        {typed && <div className="flex items-center gap-1 px-4 pb-1 max-xl:pt-3" data-search-scopes>
                            {categories.map((cat) => (
                                <button
                                    key={cat.id}
                                    type="button"
                                    aria-pressed={category === cat.id}
                                    onClick={() => {
                                        setCategory(cat.id);
                                        inputRef.current?.focus();
                                    }}
                                    className={cn("relative isolate rounded-full px-4 py-2 text-[13px] font-semibold", category === cat.id ? "text-foreground" : "text-muted hover:text-foreground")}
                                >
                                    {category === cat.id && (
                                        <motion.span layoutId={`${listId}-scope`} aria-hidden transition={{ duration: MOTION.base, ease: EASE_OUT }} className="absolute inset-0 -z-10 rounded-full bg-background" />
                                    )}
                                    {cat.label}
                                </button>
                            ))}
                        </div>}
                        {/* A thin line runs while an answer is on its way; the rows stay where they are. */}
                        <div className="relative h-0.5 overflow-hidden" aria-hidden>
                            {loading && <div className="motion-sweep absolute inset-0 -translate-x-full"><div className="mx-auto h-full w-2/5 rounded-full bg-[#d91f36]" /></div>}
                        </div>
                        {/* One height while wide, so the box does not jump between searches or between long and short previews. */}
                        <div className={cn(wide && "grid h-[min(35rem,68vh)]", showsPreview && "grid-cols-[minmax(0,1fr)_26rem]")}>
                            <motion.div layoutScroll className={cn("overflow-y-auto", wide ? rows.length === 0 && !loading && "grid items-center" : "max-h-[60vh]")}>
                                {rows.length > 0 && (
                                    <div id={listId} role="listbox" aria-label={t("search.placeholder")} onMouseLeave={aim.leave} className="px-2.5 pb-3">
                                        {rows.map((row, index) => {
                                            const active = index === activeIndex;
                                            const rowProps = {
                                                id: `${listId}-${row.key}`,
                                                active,
                                                pillId: `${listId}-pill`,
                                                query: typed,
                                                onClick: () => openRow(row),
                                                // Not onMouseEnter: a list that scrolls under a resting mouse must not steal the row.
                                                onMouseMove: (event: React.MouseEvent) => aim.over(event, () => pick(row)),
                                                onMouseLeave: aim.forget,
                                            };
                                            return (
                                                <Fragment key={row.key}>
                                                    {row.group !== rows[index - 1]?.group && (category === "all" || !typed) && (
                                                        <p role="presentation" className="px-3 pb-1.5 pt-3.5 text-xs font-semibold text-muted-foreground"><bdi>{t(GROUP_LABEL[row.group])}</bdi></p>
                                                    )}
                                                    {"entry" in row
                                                        ? <QuickFindRow entry={row.entry} {...rowProps} />
                                                        : <SearchResultRow result={row.result} recent={row.group === "recent"} {...rowProps} />}
                                                </Fragment>
                                            );
                                        })}
                                    </div>
                                )}
                                {/* Under any pages found: what became of the orders, customers and products. */}
                                {!typed ? null : failure ? (
                                    <div role="alert" className={cn("text-center", rows.length > 0 ? "px-4 pb-5 pt-2" : "py-8")}>
                                        <p className="text-sm font-medium text-[#c9252f] dark:text-rose-300">
                                            <bdi>{t(failure === "network" ? "orders.ui.searchFailedOffline" : "orders.ui.searchFailedServer")}</bdi>
                                        </p>
                                        <button
                                            type="button"
                                            onClick={retrySearch}
                                            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-background px-4 py-2 text-sm font-semibold text-foreground"
                                        >
                                            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("orders.ui.tryAgain")}
                                        </button>
                                    </div>
                                ) : results.length > 0 ? null : loading ? (
                                    <WaitingRows />
                                ) : rows.length > 0 ? null : tooShort ? (
                                    <p className="px-6 py-10 text-center text-sm font-medium text-muted"><bdi>{t("search.typeMore")}</bdi></p>
                                ) : (
                                    <LazyPart
                                        load={loadEmpty}
                                        when
                                        silent
                                        // The same words without the display face, should its download fail.
                                        fallback={<p className="px-6 py-10 text-center text-sm font-medium text-muted"><bdi>{t("search.noResults")} {typed}</bdi></p>}
                                        props={{ query: typed, meant, onUseMeant: takeMeant }}
                                    />
                                )}
                            </motion.div>
                            {showsPreview && (
                                // A column: what the preview shows scrolls by itself, its buttons stay at the foot.
                                <div ref={previewRef} className="flex min-h-0 flex-col overflow-hidden p-2.5 pt-1" data-search-preview>
                                    {activeRow ? (
                                        <LazyPart
                                            load={loadPreview}
                                            when
                                            silent
                                            fallback={PREVIEW_WAITING}
                                            props={{
                                                row: activeRow,
                                                places,
                                                actions: {
                                                    go: (href: string) => {
                                                        remember(activeRow);
                                                        go(href);
                                                    },
                                                    openRow: () => openRow(activeRow),
                                                    openEntry,
                                                    newOrderFor: canCreateOrder ? newOrderFor : undefined,
                                                    canEditProducts: places.some((entry) => entry.id === "new-product"),
                                                },
                                            }}
                                        />
                                    ) : PREVIEW_WAITING}
                                </div>
                            )}
                        </div>

                        {/* Keyboard Hint */}
                        <div className="flex items-center gap-5 border-t border-(--card-border) px-5 py-2.5 text-xs text-muted">
                            {/* One isolated phrase per hint, key inside it: in Arabic it reads «اضغط ↵ للاختيار» from the right. */}
                            <KeyHint text={t("search.hint.select")} keyLabel="↵" />
                            <KeyHint text={t("search.hint.close")} keyLabel="esc" />
                            <FermiName className="ms-auto h-4 text-muted opacity-60" />
                        </div>
                        </PresenceContext.Provider>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

const WINDOW_WIDTH = "w-[min(66rem,calc(100%-2rem))]";

// Downloaded when the search is about to open: they carry the display font, and the bar is on every page.
// As LazyParts: on a dropped connection the list goes on working without them, and they come once it is back.
const loadPreview = () => import("./search/search-preview").then((m) => m.SearchPreview);
const loadEmpty = () => import("./search/search-empty").then((m) => m.SearchEmpty);
const warmParts = () => {
    warmPart(loadPreview);
    warmPart(loadEmpty);
};
const PREVIEW_WAITING = <Skeleton className="h-52 w-full shrink-0 rounded-[22px]" />;

/**
 * Tells the dimmed layer how far below the top of the window the top bar
 * stands (a banner can sit above it until the page scrolls). The layer hangs
 * from the bar, so without this it would reach that far below the window.
 */
function useBarTop(layer: React.RefObject<HTMLElement | null>, shown: boolean) {
    useLayoutEffect(() => {
        const el = layer.current;
        const bar = el?.closest("header");
        if (!shown || !el || !bar) return;
        const measure = () => el.style.setProperty("--bar-top", `${Math.max(0, bar.getBoundingClientRect().top)}px`);
        measure();
        window.addEventListener("scroll", measure, { passive: true });
        window.addEventListener("resize", measure);
        return () => {
            window.removeEventListener("scroll", measure);
            window.removeEventListener("resize", measure);
        };
    }, [layer, shown]);
}

/** Slides an element from where it was to where a change of `moved` put it. */
function useGlide(ref: React.RefObject<HTMLElement | null>, moved: boolean) {
    const last = useRef<{ moved: boolean; left: number } | null>(null);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const left = el.getBoundingClientRect().left;
        const from = last.current;
        last.current = { moved, left };
        if (!from || from.moved === moved || from.left === left || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        el.animate([{ transform: `translateX(${from.left - left}px)` }, { transform: "none" }], { duration: MOTION.base * 1000, easing: `cubic-bezier(${EASE_OUT.join(",")})` });
    });
}

/** The shape of the rows to come. */
function WaitingRows() {
    return (
        <div aria-busy="true" className="space-y-1 px-2.5 pt-4">
            {["w-40", "w-52", "w-36", "w-44"].map((width) => (
                <div key={width} className="flex items-center gap-3 px-3 py-2">
                    <Skeleton className="h-11 w-11 rounded-xl" />
                    <div className="space-y-2">
                        <Skeleton className={cn("h-3.5", width)} />
                        <Skeleton className="h-3 w-28" />
                    </div>
                </div>
            ))}
        </div>
    );
}

const NO_ROWS: SearchRow[] = [];
const noChange = () => () => {};

/** The key that opens the search, shown in the bar only when it leaves the bar's words whole. */
function OpenKey() {
    const isMac = useSyncExternalStore(noChange, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => false);
    return (
        <kbd className="hidden shrink-0 rounded-md border border-(--card-border) bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted @md/search:block">
            {isMac ? "⌘ K" : "Ctrl K"}
        </kbd>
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
        <header className="app-header backdrop-blur-md backdrop-saturate-150" data-scrolled={scrolled} data-hidden={hidden} data-search-open={searchOpen || undefined}>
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
                    <MerchantCodeBadge />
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
                        <GoalMiniHost />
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
