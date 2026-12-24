"use client";

import type { PlanFeature } from "@scheniders/shared/plan-features";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { cn } from "@/lib/utils";
import {
    Settings,
    Package,
    ChevronRight,
    X,
    LogOut,
    Megaphone,
    Truck,
    LayoutDashboard,
    Users,
    ShoppingBag,
    Printer,
    Wallet,
    FileBarChart,
    Store,
    UsersRound,
    ScanBarcode,
    CalendarClock,
    Gift,
    LayoutGrid,
    FolderTree,
    LayoutTemplate,
    Tags,
    Boxes,
    PieChart,
    Receipt,
    Banknote,
    Undo2,
    SlidersHorizontal,
    MapPinned,
    Monitor,
    PackageOpen,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { useIsBookingStore } from "@/hooks/use-bookings";
import { usePrefetchProducts } from "@/hooks/use-products-query";
import { useLanguage } from "@/hooks/use-language";
import { useMemo, useState, type ComponentType } from "react";
import { canAccessRoute, filterNavSections } from "@/lib/route-permissions";
import { FermiMark, FermiName } from "./fermi-logo";
import { NotificationCenter } from "@/components/ui/notification-center";
import { useSettingsAttention } from "@/hooks/use-settings-attention";
import { useScrollEdgeFade } from "@/hooks/use-scroll-edge-fade";
import { TransitionLink } from "./transition-link";
import { NavInkIcon } from "./nav-ink-icon";
import { RailStack, RailStackToggle, RailTip, railPageClass, useRailStacks } from "@scheniders/ui/rail-stack";

type NavItem = {
    key: string;
    icon: ComponentType<{ className?: string }>;
    href: string;
    /**
     * `feature`: the plan tool the page is; a lock shows beside it while the shop's plan does not open it.
     * `icon`: what the folded sidebar shows for the page in its place's stack.
     */
    subItems?: { key: string; label: string; href: string; tab: string; icon: ComponentType<{ className?: string }>; feature?: PlanFeature }[];
};

/**
 * The nav used to be one flat 13-item list under a single "General" header, with
 * Settings duplicating the gear in the account strip. Grouping by what an item is
 * *for* keeps each run scannable; headers reuse the existing "General" styling.
 */
const NAV_SECTIONS: { titleKey: string; items: NavItem[] }[] = [
    {
        titleKey: "nav.general",
        items: [
            { key: "nav.dashboard", icon: LayoutDashboard, href: "/dashboard" },
            { key: "nav.orders", icon: Package, href: "/orders" },
            { key: "nav.customers", icon: Users, href: "/customers" },
            // Shown only to a store that takes bookings (see Sidebar).
            { key: "nav.bookings", icon: CalendarClock, href: "/bookings" },
            {
                key: "nav.products",
                icon: ShoppingBag,
                href: "/products",
                subItems: [
                    { key: "nav.allProducts", label: "All Products", href: "/products", tab: "products", icon: LayoutGrid },
                    { key: "nav.categories", label: "Categories", href: "/products?tab=categories", tab: "categories", icon: FolderTree },
                    { key: "nav.pageParts", label: "Page parts", href: "/products?tab=parts", tab: "parts", icon: LayoutTemplate },
                    { key: "nav.attributes", label: "Attributes", href: "/products?tab=attributes", tab: "attributes", icon: Tags },
                    { key: "nav.internalSupplies", label: "Internal Supplies", href: "/products?tab=supplies", tab: "supplies", icon: Boxes, feature: "stock.pro" },
                ],
            },
            // The shop's offers by the step the shopper sees them (order form,
            // after the order, confirmation). Members read; products.edit writes.
            { key: "nav.offers", icon: Gift, href: "/offers" },
            { key: "nav.printing", icon: Printer, href: "/printing" },
            // Returned parcels in three lanes (board layout A, 19 Dec); the Orders desk window stays too.
            { key: "nav.returns", icon: PackageOpen, href: "/returns" },
            // Shown only while the tenant ships through the Prime API (see Sidebar).
            { key: "nav.prime", icon: Truck, href: "/prime" },
        ],
    },
    {
        titleKey: "nav.groupMoney",
        items: [
            {
                key: "nav.finances",
                icon: Wallet,
                href: "/finances",
                subItems: [
                    // The Finances page's own tabs, then the old, fuller page behind "Advanced".
                    { key: "nav.financesSummary", label: "Summary", href: "/finances", tab: "summary", icon: PieChart },
                    { key: "nav.financesExpenses", label: "Expenses", href: "/finances?tab=expenses", tab: "expenses", icon: Receipt },
                    { key: "nav.financesSalaries", label: "Salaries", href: "/finances?tab=salaries", tab: "salaries", icon: Banknote, feature: "payroll" },
                    { key: "nav.financesReturns", label: "Returns", href: "/finances?tab=returns", tab: "returns", icon: Undo2 },
                    { key: "nav.financesAdvanced", label: "Advanced page", href: "/finances/advanced", tab: "advanced", icon: SlidersHorizontal, feature: "finance.full" },
                ],
            },
            { key: "nav.ads", icon: Megaphone, href: "/ads" },
            { key: "nav.reports", icon: FileBarChart, href: "/reports" },
        ],
    },
    {
        titleKey: "nav.groupWorkspace",
        items: [
            // Store owns its own sub-navigation in-page (Command Center / Editor /
            // Reviews / Cart Recovery), so the sidebar keeps a single entry.
            { key: "nav.store", icon: Store, href: "/store" },
            // The till section opens on Shops & rules (shops, till rules, PINs);
            // the selling screen is full screen, so it is a sub-link, shown only
            // to those who may sell. The Data Vault now lives in Settings.
            {
                key: "nav.till",
                icon: ScanBarcode,
                href: "/till/shops",
                subItems: [
                    { key: "nav.tillShops", label: "Shops & rules", href: "/till/shops", tab: "till-shops", icon: MapPinned },
                    { key: "nav.tillScreen", label: "Selling screen", href: "/till", tab: "till-screen", icon: Monitor },
                ],
            },
            { key: "nav.team", icon: UsersRound, href: "/team" },
        ],
    },
];

// Flat list for the mobile drawer and the loading placeholder.
const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap(section => section.items);

/** The setup guide finds a menu item by its page: "/products" is "nav-products" (lib/merchant-guide/route.ts). */
function navGuideId(href: string): string {
    return `nav-${href.slice(1)}`;
}


interface SidebarProps {
    collapsed: boolean;
    setCollapsed: (v: boolean) => void;
    isMobile?: boolean;
    mobileMenuOpen?: boolean;
    setMobileMenuOpen?: (v: boolean) => void;
}

export function Sidebar({
    collapsed,
    setCollapsed,
    isMobile = false,
    mobileMenuOpen = false,
    setMobileMenuOpen
}: SidebarProps) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();
    // Every screen of the advanced Finances page lights its one sub-link, whatever its own tab;
    // the till section has no tabs, only Shops & rules (the selling screen hides the sidebar).
    const currentTab = pathname.startsWith("/finances/advanced")
        ? "advanced"
        : pathname.startsWith("/till/shops")
            ? "till-shops"
            : searchParams?.get("tab") || (pathname.startsWith("/finances") ? "summary" : "products");
    const { user, profile, role, permissions, profileLoaded, signOut, isLoading: authLoading } = useAuth();
    // Only the links this user may open: the same rules PageGuard enforces.
    const prime = usePrimeConnection();
    const bookingStore = useIsBookingStore();
    const navSections = useMemo(
        () =>
            filterNavSections(NAV_SECTIONS, role, permissions).map((section) => ({
                ...section,
                items: section.items.filter(
                    (item) => (item.href !== "/prime" || prime.connected) && (item.href !== "/bookings" || bookingStore),
                ),
            })),
        [role, permissions, prime.connected, bookingStore],
    );
    // Until the role is known, filtering keeps only the ungated links, which
    // then jump to the full list. Hold placeholder rows in their place instead.
    const navPlaceholder = (
        <div aria-hidden className="space-y-0">
            {NAV_ITEMS.map((item) => (
                <div key={item.href} className={cn("flex items-center py-2.5", collapsed && !isMobile ? "justify-center" : "gap-3 px-3")}>
                    <div className="w-[22px] h-[22px] rounded-md bg-white/[0.06] animate-pulse flex-shrink-0" />
                    {!(collapsed && !isMobile) && <div className="h-3 w-24 rounded bg-white/[0.06] animate-pulse" />}
                </div>
            ))}
        </div>
    );
    const canOpenSettings = canAccessRoute("/settings", role, permissions);
    // The number on the gear: Settings items that need the shop (wallet running
    // out, no staff alert number, no WhatsApp number). See lib/settings-attention.ts.
    const settingsAttention = useSettingsAttention(canOpenSettings).length;
    const prefetchProducts = usePrefetchProducts();
    const { t } = useLanguage();
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    // Folded, a place with several pages opens them under its icon (packages/ui rail-stack).
    const stacks = useRailStacks("sidebar-stacks");
    // On a tablet in landscape the link list scrolls with no scrollbar: the end
    // that hides links fades out, so a link cut in half at the edge reads as
    // "more this way", not as a broken stray mark. Desktop (xl) keeps its look.
    const { ref: navScrollRef, edges: navEdges } = useScrollEdgeFade();

    // On mobile, always show expanded sidebar in the drawer
    const isCollapsed = isMobile ? false : collapsed;

    // Handle nav click on mobile - close menu
    const handleNavClick = () => {
        if (isMobile && setMobileMenuOpen) {
            setMobileMenuOpen(false);
        }
    };

    // Handle logout
    const handleLogout = async () => {
        await signOut();
        router.push("/login");
    };

    // Motion presets — tuned for a luxurious, responsive sidebar collapse
    const sidebarSpring = { type: "spring" as const, stiffness: 260, damping: 32, mass: 0.9 };
    const labelVariants = {
        collapsed: { opacity: 0, width: 0, transition: { duration: 0.16, ease: [0.65, 0, 0.35, 1] as const } },
        expanded: { opacity: 1, width: "auto" as const, transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const, delay: 0.08 } },
    };
    const headerVariants = {
        collapsed: { opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.16, ease: [0.65, 0, 0.35, 1] as const } },
        expanded: { opacity: 1, height: "auto" as const, marginBottom: 12, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const, delay: 0.05 } },
    };

    // A section owns its nested routes: /store/reviews and /store/recovery are
    // reached through Store's own tabs, so Store stays lit while you are on them.
    const isItemActive = (item: NavItem) => pathname === item.href
        || pathname.startsWith(`${item.href}/`)
        || Boolean(item.subItems && pathname.startsWith(item.href));
    const reduceMotion = useReducedMotion();
    // The active pill glides from the old item to the new one, then rests.
    const activePillTransition = reduceMotion
        ? { duration: 0 }
        : { type: "spring" as const, stiffness: 520, damping: 42, mass: 0.8 };

    const renderNavItem = (item: NavItem) => {
        const isActive = isItemActive(item);
        const stacked = collapsed && !isMobile && (item.subItems?.length ?? 0) > 1;
        const stackOpen = stacked && stacks.isOpen(item.href, isActive);
        return (
            <div key={item.href} className="flex flex-col">
                <div className="relative">
                <TransitionLink
                    href={item.href}
                    prefetch={true}
                    data-guide={navGuideId(item.href)}
                    onMouseEnter={() => {
                        // Intent-based rigorous prefetching
                        if (["/products", "/finances"].includes(item.href)) prefetchProducts();
                    }}
                    className={cn(
                        "flex items-center py-2.5 rounded-2xl transition-colors duration-200 group relative isolate",
                        collapsed
                            ? "justify-center w-full"
                            : "gap-3 px-3",
                        isActive
                            ? "text-white"
                            : "text-zinc-500 hover:text-white hover:bg-white/[0.03]"
                    )}
                    title={collapsed ? t(item.key) : undefined}
                >
                    {isActive && (
                        <motion.span
                            layoutId="sidebar-active-pill"
                            aria-hidden="true"
                            transition={activePillTransition}
                            className="pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-white/[0.06]"
                        >
                            {/* The accent mark stretches as the pill lands, then settles. */}
                            <motion.span
                                initial={reduceMotion ? false : { scaleY: 2.2 }}
                                animate={{ scaleY: 1 }}
                                transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                                className="absolute left-0 top-1/2 -mt-2 h-4 w-[3px] rounded-r-full bg-[var(--nav-accent)]"
                            />
                        </motion.span>
                    )}
                    <NavInkIcon
                        icon={item.icon}
                        active={isActive}
                        className={cn(
                            "transition-colors duration-200",
                            isActive ? "text-[var(--nav-accent)]" : "text-zinc-500 group-hover:text-white"
                        )}
                    />

                    <motion.span
                        initial={false}
                        animate={collapsed ? "collapsed" : "expanded"}
                        variants={labelVariants}
                        className="font-medium text-[15px] whitespace-nowrap overflow-hidden inline-block"
                    >
                        {t(item.key)}
                    </motion.span>

                </TransitionLink>
                {stacked && (
                    <RailStackToggle
                        open={stackOpen}
                        onToggle={() => stacks.toggle(item.href, stackOpen)}
                        label={t(item.key)}
                        actionLabel={t(stackOpen ? "nav.hidePages" : "nav.showPages", { place: t(item.key) })}
                        accent="var(--nav-accent)"
                        className="bottom-0.5 right-1"
                    />
                )}
                </div>

                {/* Folded: the place's pages as a stack of icons under it. */}
                {stackOpen && item.subItems && (
                    <RailStack label={t(item.key)}>
                        {item.subItems.map(subItem => {
                            const here = isActive && currentTab === subItem.tab;
                            const SubIcon = subItem.icon;
                            return (
                                <RailTip key={subItem.href} label={t(subItem.key)}>
                                    <TransitionLink
                                        href={subItem.href}
                                        aria-label={t(subItem.key)}
                                        aria-current={here ? "page" : undefined}
                                        className={railPageClass(here)}
                                    >
                                        <SubIcon className={cn("w-[18px] h-[18px]", here && "text-[var(--nav-accent)]")} />
                                    </TransitionLink>
                                </RailTip>
                            );
                        })}
                    </RailStack>
                )}

                {/* Sub Navigation for Desktop Sidebar */}
                <AnimatePresence initial={false}>
                    {item.subItems && isActive && !collapsed && !isMobile && (
                        <motion.div
                            key="subnav"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden"
                        >
                            <div className="relative mt-3 mb-0">
                                <div className="absolute left-[22px] top-0 bottom-3 w-[2px] bg-white/10 rounded-full" />
                                <motion.div
                                    initial="hidden"
                                    animate="visible"
                                    variants={{
                                        hidden: {},
                                        visible: { transition: { staggerChildren: 0.04, delayChildren: 0.08 } },
                                    }}
                                    className="flex flex-col gap-0 pl-[42px] pr-3"
                                >
                                    {item.subItems.map(subItem => {
                                        const isSubActive = currentTab === subItem.tab;
                                        return (
                                            <motion.div
                                                key={subItem.href}
                                                variants={{
                                                    hidden: { opacity: 0, x: -6 },
                                                    visible: { opacity: 1, x: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } },
                                                }}
                                            >
                                                <TransitionLink
                                                    href={subItem.href}
                                                    className={cn(
                                                        "text-[14px] py-1.5 px-3 rounded-xl transition-all relative flex items-center group",
                                                        isSubActive
                                                            ? "text-white bg-white/10 font-medium shadow-sm ring-1 ring-white/5"
                                                            : "text-zinc-400 hover:text-white hover:bg-white/5"
                                                    )}
                                                >
                                                    <div className={cn(
                                                        "absolute -left-[22px] w-[6px] h-[6px] rounded-full transition-all duration-300 ring-[4px] ring-[#1E1E1E]",
                                                        isSubActive
                                                            ? "bg-[#E4B5D1] shadow-[0_0_10px_rgba(228,181,209,0.8)] scale-110"
                                                            : "bg-zinc-700 group-hover:bg-zinc-500"
                                                    )} />
                                                    {t(subItem.key)}
                                                    {subItem.feature && <PlanTabLock feature={subItem.feature} className="ml-auto" />}
                                                </TransitionLink>
                                            </motion.div>
                                        );
                                    })}
                                </motion.div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        );
    };

    // Desktop sidebar
    if (!isMobile) {
        return (
            <motion.aside
                initial={false}
                animate={{
                    width: collapsed ? 72 : 256,
                    paddingLeft: collapsed ? 0 : 24,
                    paddingRight: collapsed ? 0 : 24,
                }}
                transition={sidebarSpring}
                // Paints over the setup guide's card, so the card keeps clear of it (merchant-guide/card-spot.ts).
                data-guide-keep-clear=""
                className="fixed left-4 top-4 bottom-4 w-[256px] px-6 bg-[#1E1E1E] rounded-[32px] flex flex-col py-6 text-white shadow-lg shadow-black/20 z-50 border border-white/5"
            >
                {/* Collapse Toggle Button */}
                <motion.button
                    onClick={() => setCollapsed(!collapsed)}
                    data-guide="nav-toggle"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    className="absolute -right-3 top-16 z-10 w-8 h-8 rounded-full bg-[#E4B5D1] hover:bg-[#d9a0c4] flex items-center justify-center shadow-md hover:shadow-lg border-[3px] border-[#1E1E1E]"
                    aria-label={t(collapsed ? "nav.expandSidebar" : "nav.collapseSidebar")}
                >
                    <motion.span
                        animate={{ rotate: collapsed ? 0 : 180 }}
                        transition={{ type: "spring", stiffness: 300, damping: 24 }}
                        className="flex"
                    >
                        <ChevronRight className="w-4 h-4 text-zinc-800" strokeWidth={2.5} />
                    </motion.span>
                </motion.button>

                {/* Logo Section */}
                <motion.div
                    initial={false}
                    // Folded, the 36px mark sits in the middle of the 72px rail.
                    animate={{ paddingLeft: collapsed ? 18 : 8 }}
                    transition={sidebarSpring}
                    role="img"
                    aria-label="Fermi"
                    className="flex items-center h-9 mb-8 overflow-hidden pl-2"
                >
                    <FermiMark className="w-[36px] h-[32px] flex-shrink-0" />
                    {/* The space before the name lives inside the folding span (framer
                        does not animate `gap`), so it folds away with the name. */}
                    <motion.span
                        initial={false}
                        animate={collapsed ? "collapsed" : "expanded"}
                        variants={labelVariants}
                        className="overflow-hidden inline-block flex-shrink-0"
                    >
                        <FermiName className="block ml-2.5 w-[58px] h-[32px]" />
                    </motion.span>
                </motion.div>

                {/* Navigation */}
                <nav
                    ref={navScrollRef}
                    className={cn(
                        "flex-1 space-y-0 overflow-y-auto overflow-x-hidden scrollbar-hide px-2",
                        navEdges.top && navEdges.bottom && "max-xl:[mask-image:linear-gradient(to_bottom,transparent,black_28px,black_calc(100%-28px),transparent)]",
                        navEdges.top && !navEdges.bottom && "max-xl:[mask-image:linear-gradient(to_bottom,transparent,black_28px)]",
                        !navEdges.top && navEdges.bottom && "max-xl:[mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)]"
                    )}
                >
                    {!profileLoaded ? navPlaceholder : (
                        <>
                            {navSections.map((section, sectionIndex) => (
                                <div key={section.titleKey} className={sectionIndex > 0 ? (collapsed ? "mt-2" : "mt-5") : undefined}>
                                    <motion.div
                                        initial={false}
                                        animate={collapsed ? "collapsed" : "expanded"}
                                        variants={headerVariants}
                                        className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest px-1 overflow-hidden mb-3"
                                    >
                                        {t(section.titleKey)}
                                    </motion.div>
                                    {section.items.map(renderNavItem)}
                                </div>
                            ))}
                        </>
                    )}
                </nav>

                {/* User Section */}
                {user && (
                    <div className={cn(
                        "mt-4 pt-4 border-t border-white/10 px-2",
                        collapsed ? "flex flex-col items-center" : ""
                    )}>
                        <motion.div
                            initial={false}
                            animate={collapsed ? "collapsed" : "expanded"}
                            variants={headerVariants}
                            className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest px-1 overflow-hidden mb-3"
                        >
                            {t("nav.account")}
                        </motion.div>

                        {/* User Info */}
                        <div className={cn(
                            "flex items-center gap-3 mb-3",
                            collapsed ? "justify-center" : "px-3"
                        )}>
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FBE38E] to-[#F4C7CF] flex items-center justify-center flex-shrink-0 overflow-hidden">
                                {profile?.avatar_url ? (
                                    <img loading="lazy" decoding="async" src={profile.avatar_url} alt={profile.display_name || "User"} className="w-full h-full object-cover" />
                                ) : (
                                    <span className="text-[#1E1E1E] font-semibold text-sm">
                                        {(profile?.display_name || user.email)?.charAt(0).toUpperCase()}
                                    </span>
                                )}
                            </div>
                            <AnimatePresence initial={false}>
                                {!collapsed && (
                                    <motion.div
                                        key="user-info"
                                        initial={{ opacity: 0, width: 0 }}
                                        animate={{ opacity: 1, width: "auto" }}
                                        exit={{ opacity: 0, width: 0 }}
                                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                                        className="flex-1 min-w-0 overflow-hidden"
                                    >
                                        <p className="text-white text-sm font-medium truncate">
                                            {profile?.display_name || user.email?.split("@")[0]}
                                        </p>
                                        <p className="text-zinc-500 text-xs truncate">
                                            {user.email}
                                        </p>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Action Group: Notifications · Settings · Logout */}
                        {!showLogoutConfirm ? (
                            <div className={cn(
                                collapsed
                                    ? "flex flex-col items-center gap-1.5"
                                    : "flex items-stretch bg-white/4 rounded-2xl border border-white/6 p-1 mx-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
                            )}>
                                <div className={cn(
                                    collapsed ? "" : "flex-1 flex items-center justify-center [&>button]:w-full [&>button]:bg-transparent [&>button]:border-0 [&>button]:rounded-xl [&>button]:h-9"
                                )}>
                                    <NotificationCenter />
                                </div>
                                {canOpenSettings && !collapsed && <div className="w-px self-center h-5 bg-white/8" />}
                                {canOpenSettings && <Link
                                    href="/settings"
                                    className={cn(
                                        "relative flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/6 transition-all",
                                        collapsed ? "w-10 h-10" : "flex-1 h-9"
                                    )}
                                    title={settingsAttention > 0 ? t("nav.settingsAttention", { count: settingsAttention }) : t("nav.settings")}
                                >
                                    <Settings className="w-[18px] h-[18px]" />
                                    {settingsAttention > 0 && (
                                        <span className="absolute right-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-none text-white">
                                            {settingsAttention}
                                        </span>
                                    )}
                                </Link>}
                                {!collapsed && <div className="w-px self-center h-5 bg-white/8" />}
                                <button
                                    onClick={() => setShowLogoutConfirm(true)}
                                    className={cn(
                                        "flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-all",
                                        collapsed ? "w-10 h-10" : "flex-1 h-9"
                                    )}
                                    title={t("nav.logout")}
                                >
                                    <LogOut className="w-[18px] h-[18px]" />
                                </button>
                            </div>
                        ) : (
                            <div className={cn(
                                "space-y-2",
                                collapsed ? "w-full" : ""
                            )}>
                                {!collapsed && (
                                    <p className="text-xs text-zinc-400 px-3">{t("nav.logoutConfirm")}</p>
                                )}
                                <div className={cn(
                                    "flex gap-2",
                                    collapsed ? "flex-col px-1" : "px-3"
                                )}>
                                    <button
                                        onClick={handleLogout}
                                        disabled={authLoading}
                                        className={cn(
                                            "flex-1 py-2 rounded-xl text-xs font-medium transition-colors",
                                            "bg-red-500/20 text-red-400 hover:bg-red-500/30",
                                            collapsed ? "px-2" : ""
                                        )}
                                    >
                                        {collapsed ? t("common.yes") : t("nav.logout")}
                                    </button>
                                    <button
                                        onClick={() => setShowLogoutConfirm(false)}
                                        className={cn(
                                            "flex-1 py-2 rounded-xl text-xs font-medium transition-colors",
                                            "bg-white/10 text-zinc-400 hover:bg-white/20",
                                            collapsed ? "px-2" : ""
                                        )}
                                    >
                                        {collapsed ? t("common.no") : t("common.cancel")}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </motion.aside>
        );
    }

    // Mobile sidebar drawer
    return (
        <AnimatePresence>
            {mobileMenuOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setMobileMenuOpen?.(false)}
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
                    />

                    {/* Drawer */}
                    <motion.aside
                        initial={{ x: "-100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "-100%" }}
                        transition={{ type: "spring", damping: 25, stiffness: 300 }}
                        className="fixed left-0 top-0 bottom-0 w-[280px] max-w-[85vw] bg-[#1E1E1E] flex flex-col py-6 px-4 text-white shadow-2xl z-60"
                        style={{ paddingTop: "calc(var(--safe-area-top) + 1.5rem)" }}
                    >
                        {/* Header with Close Button */}
                        <div className="flex items-center justify-between mb-8 px-2">
                            <div role="img" aria-label="Fermi" className="flex items-center gap-2.5">
                                <FermiMark className="w-[36px] h-[32px] flex-shrink-0" />
                                <FermiName className="w-[58px] h-[32px]" />
                            </div>
                            <button
                                onClick={() => setMobileMenuOpen?.(false)}
                                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Navigation */}
                        <nav className="flex-1 space-y-1 overflow-y-auto scrollbar-hide">
                            {!profileLoaded ? navPlaceholder : navSections.map((section, sectionIndex) => (
                                <div key={section.titleKey} className={sectionIndex > 0 ? "mt-5" : undefined}>
                                    <div className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-3 px-3">
                                        {t(section.titleKey)}
                                    </div>
                                    {section.items.map((item) => {
                                        const isActive = pathname === item.href;
                                        return (
                                        <TransitionLink
                                            key={item.href}
                                            href={item.href}
                                            prefetch={true}
                                            data-guide={navGuideId(item.href)}
                                            onClick={handleNavClick}
                                            onMouseEnter={() => {
                                                // Intent-based rigorous prefetching
                                                if (["/products", "/finances"].includes(item.href)) prefetchProducts();
                                            }}
                                            className={cn(
                                                "flex items-center gap-4 py-4 px-4 rounded-2xl transition-all duration-200",
                                                isActive
                                                    ? "bg-white/10 text-white"
                                                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                                            )}
                                        >
                                            <item.icon className="w-5 h-5 flex-shrink-0" />
                                            <span className="font-medium text-base">
                                                {t(item.key)}
                                            </span>
                                            {isActive && (
                                                <div className="ml-auto w-2 h-2 rounded-[2px] bg-[var(--nav-accent)] shadow-[0_0_10px_color-mix(in_srgb,var(--nav-accent)_60%,transparent)]" />
                                            )}
                                        </TransitionLink>
                                        );
                                    })}
                                </div>
                            ))}
                        </nav>

                        {/* Mobile User Section */}
                        {user && (
                            <div className="mt-auto border-t border-white/10 p-4">
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FBE38E] to-[#F4C7CF] flex items-center justify-center flex-shrink-0 overflow-hidden">
                                        {profile?.avatar_url ? (
                                            <img loading="lazy" decoding="async" src={profile.avatar_url} alt={profile.display_name || "User"} className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="text-[#1E1E1E] font-semibold text-base">
                                                {(profile?.display_name || user.email)?.charAt(0).toUpperCase()}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-white text-base font-medium truncate">
                                            {profile?.display_name || user.email?.split("@")[0]}
                                        </p>
                                        <p className="text-zinc-500 text-sm truncate">
                                            {user.email}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    onClick={handleLogout}
                                    disabled={authLoading}
                                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 text-white font-medium hover:bg-white/20 transition-colors"
                                >
                                    <LogOut className="w-5 h-5" />
                                    <span>{t("nav.logout")}</span>
                                </button>
                            </div>
                        )}
                    </motion.aside>
                </>
            )}
        </AnimatePresence>
    );
}
