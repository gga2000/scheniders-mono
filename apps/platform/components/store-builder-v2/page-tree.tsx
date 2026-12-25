"use client";

import { useEffect, useState } from "react";
import type { CustomPage, LocaleCode, PageId } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import {
    Ban,
    BookOpen,
    Calendar,
    CalendarClock,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    EyeOff,
    Plus,
    CreditCard,
    FlaskConical,
    FolderOpen,
    Heart,
    HelpCircle,
    History,
    Home,
    Languages,
    Lock,
    Package,
    Palette,
    Phone,
    RotateCcw,
    Scroll,
    Search,
    ShoppingBag,
    ShoppingCart,
    Signpost,
    Ticket,
    Boxes,
    BarChart3,
    Award,
    FileText,
    Menu,
    Truck,
    Users,
    MessageSquareText,
    Gift,
    Clock,
    Ruler,
    SearchCheck,
    PackageOpen,
    Sparkles,
    type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { useResolvedEditorLocale } from "@/lib/editor-locale-context";
import { useEditorMode } from "@/lib/editor-mode-context";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { SETTING_PLAN_FEATURE } from "./setting-plan";

/* ─────────────────────────────────────────────────────────────────── */
/* Tree definition                                                      */
/* ─────────────────────────────────────────────────────────────────── */

interface PageNode {
    id: PageId;
    icon: LucideIcon;
    /** Editor-locale-aware label resolver. */
    labelKey: keyof typeof STRINGS.page_tree;
    /** Original English label, used by getPageLabel for back-compat. */
    label: string;
}

interface PageGroup {
    group: string;
    groupKey: keyof typeof STRINGS.page_tree;
    items: PageNode[];
}

export const TREE: PageGroup[] = [
    {
        group: "Storefront",
        groupKey: "group_storefront",
        items: [{ id: "home", icon: Home, labelKey: "page_home", label: "Home" }],
    },
    {
        group: "Shop",
        groupKey: "group_shop",
        items: [
            { id: "category", icon: FolderOpen, labelKey: "page_category", label: "Category" },
            { id: "product", icon: ShoppingBag, labelKey: "page_product", label: "Product detail" },
            { id: "search", icon: Search, labelKey: "page_search", label: "Search" },
        ],
    },
    {
        group: "Order",
        groupKey: "group_order",
        items: [
            { id: "cart", icon: ShoppingCart, labelKey: "page_cart", label: "Cart" },
            { id: "checkout", icon: CreditCard, labelKey: "page_checkout", label: "Checkout" },
            { id: "checkout_success", icon: CheckCircle2, labelKey: "page_checkout_success", label: "Thank you" },
            { id: "track", icon: Package, labelKey: "page_track", label: "Track order" },
        ],
    },
    {
        group: "Pages",
        groupKey: "group_pages",
        items: [
            { id: "about", icon: BookOpen, labelKey: "page_about", label: "About" },
            { id: "faq", icon: HelpCircle, labelKey: "page_faq", label: "FAQ" },
            { id: "contact", icon: Phone, labelKey: "page_contact", label: "Contact" },
        ],
    },
    {
        group: "Policies",
        groupKey: "group_policies",
        items: [
            { id: "policy_shipping", icon: Truck, labelKey: "page_policy_shipping", label: "Shipping" },
            { id: "policy_returns", icon: RotateCcw, labelKey: "page_policy_returns", label: "Returns" },
            { id: "policy_privacy", icon: Lock, labelKey: "page_policy_privacy", label: "Privacy" },
            { id: "policy_terms", icon: Scroll, labelKey: "page_policy_terms", label: "Terms" },
        ],
    },
    {
        group: "System",
        groupKey: "group_system",
        items: [{ id: "not_found", icon: Ban, labelKey: "page_not_found", label: "404" }],
    },
];

/** Look up a page's human label from the tree. Falls back to the id.
 *  Optional `locale` resolves to the localized label; omitting it
 *  preserves the historical English-only behaviour callers depend on. */
export function getPageLabel(id: PageId, locale?: LocaleCode): string {
    for (const group of TREE) {
        for (const item of group.items) {
            if (item.id === id) {
                if (locale) return t(STRINGS.page_tree[item.labelKey], locale);
                return item.label;
            }
        }
    }
    return id;
}

/** Localized label for a settings screen (breadcrumbs, headers). */
export function getSettingLabel(
    id: SettingsSectionId,
    locale: LocaleCode,
): string {
    const node = [...PRIMARY_SETTINGS, ...ADVANCED_SETTINGS].find(
        (s) => s.id === id,
    );
    if (!node) return id;
    return t(STRINGS.page_tree[node.labelKey], locale);
}

/** Settings section ids (not PageId — distinct namespace). */
export type SettingsSectionId =
    | "brand_kit"
    | "experiments"
    | "segments"
    | "scheduled"
    | "versions"
    | "health"
    | "i18n"
    | "shipping"
    | "discounts"
    | "bundles"
    | "cart_recovery"
    | "pixels"
    | "loyalty"
    | "order_status"
    | "free_gift"
    | "delivery_times"
    | "kids_sizes"
    | "booking"
    | "finding"
    | "single_product"
    | "template_updates"
    | "custom_pages"
    | "nav"
    | "redirects";

interface SettingsNode {
    id: SettingsSectionId;
    icon: LucideIcon;
    labelKey: keyof typeof STRINGS.page_tree;
    label: string;
}

// Primary settings — always visible at the top of the Settings group.
const PRIMARY_SETTINGS: SettingsNode[] = [
    { id: "brand_kit", icon: Palette, labelKey: "setting_brand_kit", label: "Style & branding" },
    { id: "health", icon: Heart, labelKey: "setting_health", label: "Store health" },
    { id: "i18n", icon: Languages, labelKey: "setting_i18n", label: "Languages" },
];

// Advanced settings — collapsed by default, persisted in localStorage.
const ADVANCED_SETTINGS: SettingsNode[] = [
    { id: "segments", icon: Users, labelKey: "setting_segments", label: "Audiences" },
    { id: "experiments", icon: FlaskConical, labelKey: "setting_experiments", label: "A/B tests" },
    { id: "scheduled", icon: Calendar, labelKey: "setting_scheduled", label: "Scheduled changes" },
    { id: "shipping", icon: Truck, labelKey: "setting_shipping", label: "Shipping rates" },
    { id: "discounts", icon: Ticket, labelKey: "setting_discounts", label: "Discount codes" },
    { id: "bundles", icon: Boxes, labelKey: "setting_bundles", label: "Bundles" },
    { id: "cart_recovery", icon: ShoppingCart, labelKey: "setting_cart_recovery", label: "Cart recovery" },
    { id: "pixels", icon: BarChart3, labelKey: "setting_pixels", label: "Pixels & tracking" },
    { id: "loyalty", icon: Award, labelKey: "setting_loyalty", label: "Loyalty points" },
    { id: "order_status", icon: MessageSquareText, labelKey: "setting_order_status", label: "Order tracking messages" },
    { id: "free_gift", icon: Gift, labelKey: "setting_free_gift", label: "Free gift" },
    { id: "delivery_times", icon: Clock, labelKey: "setting_delivery_times", label: "Delivery times" },
    { id: "kids_sizes", icon: Ruler, labelKey: "setting_kids_sizes", label: "Sizes & gift wrap" },
    { id: "booking", icon: CalendarClock, labelKey: "setting_booking", label: "Bookings & hours" },
    { id: "finding", icon: SearchCheck, labelKey: "setting_finding", label: "Helping shoppers" },
    { id: "single_product", icon: PackageOpen, labelKey: "setting_single_product", label: "One-product home" },
    { id: "template_updates", icon: Sparkles, labelKey: "setting_template_updates", label: "Template updates" },
    { id: "custom_pages", icon: FileText, labelKey: "setting_custom_pages", label: "Custom pages" },
    { id: "nav", icon: Menu, labelKey: "setting_nav", label: "Navigation" },
    { id: "versions", icon: History, labelKey: "setting_versions", label: "Version history" },
    { id: "redirects", icon: Signpost, labelKey: "setting_redirects", label: "Redirects" },
];

/** The rail icon for a settings screen, so each screen's header shows the same mark. */
export function settingIcon(id: SettingsSectionId): LucideIcon {
    const node = [...PRIMARY_SETTINGS, ...ADVANCED_SETTINGS].find((n) => n.id === id);
    return node ? node.icon : FileText;
}

const ADVANCED_OPEN_KEY = "schneiders.builder.advanced.open";

/* Group + setting → tinted icon-tile class (see `.sb-tile--*` in globals.css).
 * Coloring nav icons by store-area makes the rail scannable and mirrors the
 * inspector's tile language for left/right symmetry. */
function groupTintClass(group: string): string {
    switch (group) {
        case "Storefront":
            return "sb-tile--hero";
        case "Shop":
            return "sb-tile--products";
        case "Order":
            return "sb-tile--trust";
        case "Pages":
            return "sb-tile--content";
        default:
            return "sb-tile--page";
    }
}

export const SETTING_TINT: Record<SettingsSectionId, string> = {
    brand_kit: "sb-tile--products",
    health: "sb-tile--story",
    i18n: "sb-tile--hero",
    segments: "sb-tile--trust",
    experiments: "sb-tile--conversion",
    scheduled: "sb-tile--content",
    shipping: "sb-tile--trust",
    discounts: "sb-tile--conversion",
    bundles: "sb-tile--conversion",
    cart_recovery: "sb-tile--conversion",
    pixels: "sb-tile--page",
    loyalty: "sb-tile--conversion",
    order_status: "sb-tile--trust",
    free_gift: "sb-tile--conversion",
    delivery_times: "sb-tile--trust",
    kids_sizes: "sb-tile--products",
    booking: "sb-tile--trust",
    finding: "sb-tile--products",
    single_product: "sb-tile--hero",
    template_updates: "sb-tile--story",
    custom_pages: "sb-tile--page",
    nav: "sb-tile--page",
    versions: "sb-tile--page",
    redirects: "sb-tile--trust",
};

/* ─────────────────────────────────────────────────────────────────── */
/* Component                                                            */
/* ─────────────────────────────────────────────────────────────────── */

export interface PageTreeProps {
    active: PageId;
    onSelect: (page: PageId) => void;
    onSelectSetting?: (id: SettingsSectionId) => void;
    /**
     * Optional per-page section counts. When provided, each tree row
     * shows a small numeric badge so merchants can see at a glance which
     * pages still need content.
     */
    sectionCounts?: Partial<Record<PageId, number>>;
    /** Override the editor locale (otherwise read from EditorLocaleContext). */
    activeLocale?: LocaleCode;
    /** Merchant-authored custom pages (E4). When provided, a selectable
     *  "Custom pages" group is rendered below the system pages. */
    customPages?: CustomPage[];
    /** Id of the custom page currently being authored (null = a system page). */
    activeCustomPageId?: string | null;
    /** Select a custom page → author its sections in the canvas. */
    onSelectCustomPage?: (id: string) => void;
    /** Open the custom-pages manager (create / slug / hide / delete). */
    onManageCustomPages?: () => void;
    /** Currently-open settings screen — highlights its rail button (O2). */
    activeSettingId?: SettingsSectionId | null;
    /**
     * Live-activity counts per settings screen (O3) — e.g. running
     * experiments. Rendered as small count chips on the buttons.
     */
    settingBadges?: Partial<Record<SettingsSectionId, number>>;
    /**
     * A new shop doing the basics with the setup guide: show only the screen
     * the basics need (Brand kit) and lock the rest until the basics are done.
     */
    setupMode?: boolean;
}

/** The screen a new shop needs for the basics. */
const SETUP_SETTINGS: SettingsNode[] = [PRIMARY_SETTINGS[0]];
/** Delivery prices wait until after the basics too (Ali, 28 Nov); checkout charges the default fee meanwhile. */
const SETUP_LOCKED = ["setting_shipping", "setup_locked_pages", "setup_locked_offers", "setup_locked_tracking", "setup_locked_advanced"] as const;

export function PageTree({
    active,
    onSelect,
    onSelectSetting,
    sectionCounts,
    activeLocale,
    customPages,
    activeCustomPageId,
    onSelectCustomPage,
    onManageCustomPages,
    activeSettingId,
    settingBadges,
    setupMode = false,
}: PageTreeProps) {
    const locale = useResolvedEditorLocale(activeLocale);
    const { mode, setMode } = useEditorMode();
    const [comingSoon, setComingSoon] = useState<SettingsSectionId | null>(null);
    const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);

    // Simple mode: settings shrink to Brand Kit + Health; the Languages
    // screen, custom pages and the whole Advanced accordion are deferred.
    const primarySettings =
        mode === "simple"
            ? PRIMARY_SETTINGS.filter((s) => s.id !== "i18n")
            : PRIMARY_SETTINGS;
    const showCustomPages = mode === "advanced" && !!onSelectCustomPage;

    // S3-03: Simple shows Home + the content Pages; the commerce/system
    // page groups (Shop, Order, Policies, System) fold behind one
    // «كل الصفحات» reveal. Deep links into a folded page auto-open it.
    const isSimpleTree = mode === "simple";
    const primaryGroups = isSimpleTree
        ? TREE.filter((g) => g.group === "Storefront" || g.group === "Pages")
        : TREE;
    const foldedGroups = isSimpleTree
        ? TREE.filter((g) => g.group !== "Storefront" && g.group !== "Pages")
        : [];
    const foldedPageCount = foldedGroups.reduce((n, g) => n + g.items.length, 0);
    const activeInFolded = foldedGroups.some((g) =>
        g.items.some((i) => i.id === active),
    );
    const [allPagesOpen, setAllPagesOpen] = useState<boolean>(false);
    useEffect(() => {
        if (activeInFolded) setAllPagesOpen(true);
    }, [activeInFolded]);

    // Total live items behind the hidden Advanced group (Simple mode).
    const liveAdvancedCount = Object.values(settingBadges ?? {}).reduce(
        (sum, n) => sum + (n ?? 0),
        0,
    );

    // Hydrate Advanced open state from localStorage.
    useEffect(() => {
        if (typeof window === "undefined") return;
        try {
            const stored = window.localStorage.getItem(ADVANCED_OPEN_KEY);
            if (stored === "true") setAdvancedOpen(true);
        } catch {
            /* ignore */
        }
    }, []);

    const toggleAdvanced = (): void => {
        setAdvancedOpen((curr) => {
            const next = !curr;
            try {
                if (typeof window !== "undefined") {
                    window.localStorage.setItem(
                        ADVANCED_OPEN_KEY,
                        next ? "true" : "false",
                    );
                }
            } catch {
                /* ignore */
            }
            return next;
        });
    };

    const handleSetting = (id: SettingsSectionId) => {
        if (onSelectSetting) {
            onSelectSetting(id);
            return;
        }
        setComingSoon(id);
        setTimeout(() => setComingSoon((curr) => (curr === id ? null : curr)), 2000);
    };

    const renderSettingButton = (item: SettingsNode): React.ReactElement => {
        const Icon = item.icon;
        const isActive = item.id === activeSettingId;
        const badge = settingBadges?.[item.id];
        const planFeature = SETTING_PLAN_FEATURE[item.id];
        return (
            <li key={item.id}>
                <button
                    type="button"
                    data-testid={`page-tree-setting-${item.id}`}
                    onClick={() => handleSetting(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                        "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all duration-150",
                        isActive
                            ? "sb-active-bar bg-background font-semibold text-foreground shadow-(--card-shadow)"
                            : "text-foreground/75 hover:bg-black/3 hover:text-foreground",
                    )}
                >
                    <span
                        aria-hidden="true"
                        className={cn("sb-tile flex h-7 w-7 shrink-0", SETTING_TINT[item.id])}
                    >
                        <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate">{t(STRINGS.page_tree[item.labelKey], locale)}</span>
                    {planFeature && <PlanTabLock feature={planFeature} className="ml-auto" />}
                    {typeof badge === "number" && badge > 0 && (
                        <span
                            data-testid={`page-tree-setting-${item.id}-badge`}
                            className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-300"
                        >
                            {badge}
                        </span>
                    )}
                    {comingSoon === item.id && (
                        <span className="ml-auto text-[9px] uppercase tracking-wide text-muted-foreground/70">
                            {t(STRINGS.page_tree.coming_soon, locale)}
                        </span>
                    )}
                </button>
            </li>
        );
    };

    if (setupMode) {
        return (
            <nav
                aria-label={t(STRINGS.page_tree.aria_label, locale)}
                data-testid="page-tree"
                data-setup-mode="true"
                className="sb-glass flex w-[264px] shrink-0 flex-col overflow-y-auto border-r border-(--card-border) p-3 text-sm"
            >
                <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    {t(STRINGS.page_tree.setup_heading, locale)}
                </div>
                <ul className="space-y-0.5">{SETUP_SETTINGS.map(renderSettingButton)}</ul>
                <div data-testid="page-tree-setup-locked" className="mt-5 border-t border-(--card-border) px-2 pt-4 text-muted-foreground">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(STRINGS.page_tree.setup_locked, locale)}
                    </div>
                    <ul className="space-y-1.5 text-[13px] opacity-60">
                        {SETUP_LOCKED.map((key) => (
                            <li key={key}>{t(STRINGS.page_tree[key], locale)}</li>
                        ))}
                    </ul>
                </div>
            </nav>
        );
    }

    return (
        <nav
            aria-label={t(STRINGS.page_tree.aria_label, locale)}
            data-testid="page-tree"
            className="sb-glass flex w-[264px] shrink-0 flex-col overflow-y-auto border-r border-(--card-border) text-sm"
        >
            <div className="p-3">
                {(() => {
                    const renderPageGroup = (group: (typeof TREE)[number]) => (
                        <div key={group.group} className="mb-4">
                            <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                {t(STRINGS.page_tree[group.groupKey], locale)}
                            </div>
                            <ul className="space-y-0.5">
                                {group.items.map((item) => {
                                    const isActive = item.id === active;
                                    const count = sectionCounts?.[item.id];
                                    const Icon = item.icon;
                                    return (
                                        <li key={item.id}>
                                            <button
                                                type="button"
                                                data-testid={`page-tree-item-${item.id}`}
                                                onClick={() => onSelect(item.id)}
                                                className={cn(
                                                    "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all duration-150",
                                                    isActive
                                                        ? "sb-active-bar bg-background font-semibold text-foreground shadow-(--card-shadow)"
                                                        : "text-foreground/75 hover:bg-black/3 hover:text-foreground",
                                                )}
                                                aria-current={isActive ? "page" : undefined}
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={cn(
                                                        "sb-tile flex h-7 w-7 shrink-0",
                                                        groupTintClass(group.group),
                                                    )}
                                                >
                                                    <Icon className="h-4 w-4" />
                                                </span>
                                                <span className="truncate">{t(STRINGS.page_tree[item.labelKey], locale)}</span>
                                                {typeof count === "number" && count > 0 && (
                                                    <span
                                                        data-testid={`page-tree-count-${item.id}`}
                                                        className={cn(
                                                            "ml-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums transition-colors",
                                                            isActive
                                                                ? "bg-foreground/10 text-foreground"
                                                                : "bg-foreground/5 text-muted-foreground group-hover:bg-foreground/10",
                                                        )}
                                                    >
                                                        {count}
                                                    </span>
                                                )}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    );
                    return (
                        <>
                            {primaryGroups.map(renderPageGroup)}
                            {foldedGroups.length > 0 && (
                                <div className="mb-4">
                                    <button
                                        type="button"
                                        data-testid="page-tree-all-pages-toggle"
                                        onClick={() => setAllPagesOpen((v) => !v)}
                                        aria-expanded={allPagesOpen}
                                        className="mb-1.5 flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-foreground/75 transition-colors hover:bg-black/3 hover:text-foreground"
                                    >
                                        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                            {tFormat(STRINGS.page_tree.all_pages, locale, {
                                                n: foldedPageCount,
                                            })}
                                        </span>
                                        {allPagesOpen ? (
                                            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                        ) : (
                                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                        )}
                                    </button>
                                    {allPagesOpen && foldedGroups.map(renderPageGroup)}
                                </div>
                            )}
                        </>
                    );
                })()}

                {/* Custom pages (E4) — selectable; authored in the canvas. */}
                {showCustomPages && onSelectCustomPage && (
                    <div className="mb-4">
                        <div className="mb-1.5 flex items-center justify-between px-2">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                {t(STRINGS.page_tree.group_custom_pages, locale)}
                            </span>
                            {onManageCustomPages && (
                                <button
                                    type="button"
                                    data-testid="page-tree-custom-manage"
                                    aria-label={t(
                                        STRINGS.page_tree.manage_custom_pages,
                                        locale,
                                    )}
                                    onClick={onManageCustomPages}
                                    className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <ul className="space-y-0.5">
                            {(customPages ?? []).map((p) => {
                                const isActive = p.id === activeCustomPageId;
                                const label =
                                    resolveI18n(p.title, locale).trim() || p.slug;
                                return (
                                    <li key={p.id}>
                                        <button
                                            type="button"
                                            data-testid={`page-tree-custom-${p.id}`}
                                            onClick={() => onSelectCustomPage(p.id)}
                                            aria-current={isActive ? "page" : undefined}
                                            className={cn(
                                                "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all duration-150",
                                                isActive
                                                    ? "sb-active-bar bg-background font-semibold text-foreground shadow-(--card-shadow)"
                                                    : "text-foreground/75 hover:bg-black/3 hover:text-foreground",
                                                p.hidden && !isActive && "opacity-60",
                                            )}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="sb-tile sb-tile--page flex h-7 w-7 shrink-0"
                                            >
                                                <FileText className="h-4 w-4" />
                                            </span>
                                            <span className="truncate">{label}</span>
                                            {p.hidden && (
                                                <EyeOff
                                                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                                    aria-hidden="true"
                                                />
                                            )}
                                            {p.sections.length > 0 && (
                                                <span
                                                    data-testid={`page-tree-custom-count-${p.id}`}
                                                    className={cn(
                                                        "ml-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums",
                                                        isActive
                                                            ? "bg-foreground/10 text-foreground"
                                                            : "bg-foreground/5 text-muted-foreground group-hover:bg-foreground/10",
                                                    )}
                                                >
                                                    {p.sections.length}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                            {(customPages ?? []).length === 0 && onManageCustomPages && (
                                <li>
                                    <button
                                        type="button"
                                        data-testid="page-tree-custom-empty"
                                        onClick={onManageCustomPages}
                                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-muted-foreground transition-colors hover:bg-black/3 hover:text-foreground"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-(--card-border)"
                                        >
                                            <Plus className="h-4 w-4" />
                                        </span>
                                        <span className="truncate">
                                            {t(STRINGS.page_tree.add_custom_page, locale)}
                                        </span>
                                    </button>
                                </li>
                            )}
                        </ul>
                    </div>
                )}
            </div>

            <div className="mt-auto border-t border-(--card-border) p-3">
                <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-foreground/80">
                    {t(STRINGS.page_tree.settings_heading, locale)}
                </div>
                <ul className="space-y-0.5">
                    {primarySettings.map(renderSettingButton)}

                    {/* Advanced (collapsed accordion) — Advanced mode only */}
                    {mode === "advanced" && (
                    <li>
                        <button
                            type="button"
                            data-testid="page-tree-advanced-toggle"
                            aria-expanded={advancedOpen}
                            onClick={toggleAdvanced}
                            className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-foreground/70 transition-all duration-150 hover:bg-black/3 hover:text-foreground"
                        >
                            {advancedOpen ? (
                                <ChevronDown
                                    className="h-3.5 w-3.5 text-current"
                                    aria-hidden="true"
                                />
                            ) : (
                                <ChevronRight
                                    className="h-3.5 w-3.5 text-current"
                                    aria-hidden="true"
                                />
                            )}
                            <span className="truncate text-[11px] font-semibold uppercase tracking-wide">
                                {t(STRINGS.page_tree.advanced_heading, locale)}
                            </span>
                        </button>
                        {advancedOpen && (
                            <ul
                                data-testid="page-tree-advanced-list"
                                className="mt-0.5 space-y-0.5 pl-3"
                            >
                                {ADVANCED_SETTINGS.map(renderSettingButton)}
                            </ul>
                        )}
                    </li>
                    )}

                    {/* UX2-10: hidden ≠ silent — when Simple hides the
                        Advanced group but live data exists behind it
                        (running experiments, segments, schedules), show a
                        count chip that elevates to Advanced on tap. */}
                    {mode === "simple" && liveAdvancedCount > 0 && (
                        <li>
                            <button
                                type="button"
                                data-testid="page-tree-advanced-live-chip"
                                onClick={() => {
                                    // The chip promises to show the live items,
                                    // so open the group that lists them too.
                                    setMode("advanced");
                                    setAdvancedOpen(true);
                                }}
                                className="mt-1 inline-flex w-full items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-2.5 py-2 text-left text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200 dark:hover:bg-amber-400/20"
                            >
                                <span
                                    aria-hidden="true"
                                    className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold"
                                >
                                    {liveAdvancedCount}
                                </span>
                                {t(STRINGS.page_tree.advanced_live_chip, locale)}
                            </button>
                        </li>
                    )}
                </ul>
            </div>
        </nav>
    );
}
