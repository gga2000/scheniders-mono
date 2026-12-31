import type { ComponentType } from "react";
import type { PlanFeature } from "@scheniders/shared/plan-features";
import {
    Package,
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
    ListOrdered,
    Tags,
    Boxes,
    Warehouse,
    PieChart,
    Receipt,
    Banknote,
    Undo2,
    SlidersHorizontal,
    MapPinned,
    Monitor,
    PackageOpen,
    MessageCircleHeart,
    Building2,
    ClipboardList,
    NotebookText,
    PackageSearch,
    Scale,
} from "lucide-react";

export type NavItem = {
    key: string;
    icon: ComponentType<{ className?: string }>;
    href: string;
    /** The words of a small mark beside the name, for a page that waits for one thing before it can work (hooks/use-nav-sections.ts). */
    mark?: string;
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
export const NAV_SECTIONS: { titleKey: string; items: NavItem[] }[] = [
    {
        titleKey: "nav.general",
        items: [
            { key: "nav.dashboard", icon: LayoutDashboard, href: "/dashboard" },
            { key: "nav.orders", icon: Package, href: "/orders" },
            {
                key: "nav.customers",
                icon: Users,
                href: "/customers",
                subItems: [
                    { key: "nav.allCustomers", label: "All customers", href: "/customers", tab: "customers", icon: Users },
                    { key: "nav.winBack", label: "Win them back", href: "/customers/win-back", tab: "win-back", icon: MessageCircleHeart, feature: "whatsapp.broadcast" },
                ],
            },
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
                    { key: "nav.stock", label: "Stock", href: "/products?tab=stock", tab: "stock", icon: Warehouse },
                    { key: "nav.priceList", label: "Price list", href: "/products/price-list", tab: "price-list", icon: ListOrdered },
                    { key: "nav.internalSupplies", label: "Internal Supplies", href: "/products?tab=supplies", tab: "supplies", icon: Boxes, feature: "stock.pro" },
                ],
            },
            // The shop's offers by the step the shopper sees them (order form,
            // after the order, confirmation). Members read; products.edit writes.
            { key: "nav.offers", icon: Gift, href: "/offers" },
            { key: "nav.printing", icon: Printer, href: "/printing" },
            // Returned parcels in three lanes (board layout A, 19 Dec); the Orders desk window stays too.
            { key: "nav.returns", icon: PackageOpen, href: "/returns" },
            // For a shop linked to Prime, and with "link it" beside it for an administrator of one that is not (hooks/use-nav-sections.ts).
            { key: "nav.prime", icon: Truck, href: "/prime" },
        ],
    },
    // Only for a store that sells to shops too (hooks/use-nav-sections.ts).
    {
        titleKey: "nav.groupWholesale",
        items: [
            { key: "nav.wholesaleShops", icon: Building2, href: "/wholesale/shops" },
            { key: "nav.wholesaleLists", icon: ClipboardList, href: "/wholesale/lists" },
            { key: "nav.wholesaleMoney", icon: NotebookText, href: "/wholesale/money" },
            { key: "nav.wholesaleSides", icon: Scale, href: "/wholesale/sides" },
            { key: "nav.wholesaleGoods", icon: PackageSearch, href: "/wholesale/goods" },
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
