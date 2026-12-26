"use client";

import { PlanGate, PlanTabLock } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useState, useMemo, useCallback, useEffect, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRecomputeInventoryMutation } from "@/hooks/use-products-query";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { Product, getStockStatus, supabase } from "@/lib/supabase";
import { productRepository } from "@/lib/repositories/product-repository";
import { useQuery } from "@tanstack/react-query";
import { QuietLink } from "@/components/layout/quiet-link";
import { StaggerContainer, StaggerItem } from "@/components/layout/page-transition";
import { motion } from "framer-motion";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import {
    Camera,
    Search,
    Package,
    ChevronDown,
    ChevronRight,
    X,
    Plus,
    RefreshCw,
    ClipboardList,
    AlertTriangle,
    CheckSquare,
    Square,
    Filter,
    Layers,
    ShoppingCart,
    DollarSign,
    TrendingUp,
} from "lucide-react";
import { DensityToggle } from "@/components/products/density-toggle";
import { ProductSortSelect } from "@/components/products/product-sort-select";
import { useBorderBoxHeight } from "@/hooks/use-border-box-height";
import { ViewModeSwitcher } from "@/components/products/view-mode-switcher";
import { formatCount, formatIQD, maskIQD } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { RevealToggle } from "@/components/ui/reveal-toggle";

// Import components
import { LowStockAlert } from "@/components/products/low-stock-alert";
import { CopiedPiecesStrip } from "@/components/products/copied-pieces/copied-pieces-strip";
import { CostRiseStrip } from "@/components/products/cost-rise/cost-rise-strip";
import { ProductSheetBar } from "@/components/products/sheet/product-sheet-bar";
import { ProductCapCard } from "@/components/plans/product-cap-card";
import { parseFilterParam } from "@/lib/product-filter-param";
import { useLinkedProductSearch } from "@/hooks/use-linked-product-search";
import { FULL_PRODUCTS_HREF, opensFullProducts } from "@/lib/products/full-page";
import { hasStockWithoutCost } from "@/lib/products/missing-cost";
import { onOwnPage } from "@/lib/products/sheet-model";
import { movesSizes } from "@/lib/products/size-price";
import { sortProducts } from "@/lib/products/sort-products";
import { AdvancedFilters, EMPTY_ADVANCED_FILTERS, FilterValues, NO_CATEGORY } from "@/components/products/advanced-filters";
import { ActiveFilterPills } from "@/components/products/active-filter-pills";
import { FilterBottomSheet } from "@/components/products/filter-bottom-sheet";
import {
    loadBulkActionsBar,
    loadCategoryCombobox,
    loadProductDeleteDialog,
    loadStockCountDialog,
    ProductsBulkBar,
    ProductsDeleteDialog,
    ProductsStockCount,
} from "@/components/products/products-parts";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { ExportMenu } from "@/components/products/export-menu";
import { exportToCSV, exportToExcel, printProductReport } from "@/lib/export-utils";
import { TableSkeleton } from "@scheniders/ui/skeletons";
import { useDropFirstText } from "@/hooks/use-first-text";
import { ProductsPageSkeleton } from "@/components/products/products-page-skeleton";

const PRODUCTS_TABS = ["products", "categories", "parts", "attributes", "stock", "supplies"] as const;
type ProductsTab = (typeof PRODUCTS_TABS)[number];

// Tabs and views other than the default grid load on first use, so opening
// /products does not parse their code (supplies, QC, categories, attributes,
// grouped/kanban/heatmap views: tens of thousands of lines).
const tabFallback = () => <TableSkeleton rows={6} cols={4} />;
// The phone list in a narrow window; the computer never downloads it. A phone has its own route: app/phone/products.
const PhoneProductsPage = dynamic(() => import("@/components/mobile/products/phone-products-page").then((m) => m.PhoneProductsPage), { loading: () => <ProductsPageSkeleton /> });
const StockTab = dynamic(() => import("@/components/products/stock/stock-tab").then((m) => m.StockTab), { loading: tabFallback });
const SuppliesTab = dynamic(() => import("@/components/products/supplies-tab").then((m) => m.SuppliesTab), { loading: tabFallback });
const AttributesTab = dynamic(() => import("@/components/products/attributes-tab").then((m) => m.AttributesTab), { loading: tabFallback });
const PagePartsTab = dynamic(() => import("@/components/products/page-parts/page-parts-tab").then((m) => m.PagePartsTab), { loading: tabFallback });
const CategoriesTabV2 = dynamic(() => import("@/components/categories/v2/categories-tab-v2").then((m) => m.CategoriesTabV2), { loading: tabFallback });

import { useCategoriesQuery, useCategoryMembershipsQuery } from "@/hooks/use-categories-query";
import { useAuth } from "@/components/auth/auth-provider";

// Virtualized views
import { VirtualizedProductGrid } from "@/components/products/virtualized-product-grid";
import { VirtualizedProductList } from "@/components/products/virtualized-product-list";

// New view modes
import { applyFillerVisibility, countFiller } from "@/lib/product-filler";
const CategoryGroupedView = dynamic(() => import("@/components/products/views/category-grouped-view").then((m) => m.CategoryGroupedView), { loading: tabFallback });
const KanbanStockBoard = dynamic(() => import("@/components/products/views/kanban-stock-board").then((m) => m.KanbanStockBoard), { loading: tabFallback });
const ProductSheetView = dynamic(() => import("@/components/products/sheet/product-sheet-view").then((m) => m.ProductSheetView), { loading: tabFallback });
const MarginHeatmapView = dynamic(() => import("@/components/products/views/margin-heatmap-view").then((m) => m.MarginHeatmapView), { loading: tabFallback });

// Analytics
import { ForecastingCards } from "@/components/products/forecasting-cards";

// Store
import { uniqueCopyValue } from "@/lib/unique-copy-value";
import { normalizeArabicText } from "@/lib/order-filter-utils";
import { clearsCompareAt } from "@/lib/utils/bulk-price";
import { useProductStore, type ViewMode } from "@/store/use-product-store";
import { ProductsFirstRunPreview } from "@/components/first-run/previews-on-demand";

export default function ProductsPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[var(--background)]"><ProductsPageSkeleton /></div>}>
            <ProductsEntry />
        </Suspense>
    );
}

/**
 * Phones open the short phone list (components/mobile/products); its tools
 * button, or a link that names a tab or a filter, shows the full page below.
 */
function ProductsEntry() {
    const isPhone = useIsMobile();
    const full = opensFullProducts(useSearchParams());
    return isPhone && !full ? <PhoneProductsPage /> : <ProductsContent />;
}

// Memoized IQD formatter cache
const iqdCache = new Map<number, string>();
function formatIQDCached(amount: number): string {
    const cached = iqdCache.get(amount);
    if (cached) return cached;
    const formatted = formatIQD(amount);
    // Keep cache size reasonable
    if (iqdCache.size > 5000) iqdCache.clear();
    iqdCache.set(amount, formatted);
    return formatted;
}

function ProductsContent() {
    const {
        products,
        loading,
        pending,
        error,
        addProduct,
        updateProduct,
        archiveProduct,
        restoreProduct,
        bulkUpdatePrices,
        bulkArchive,
        bulkRestore,
        bulkDelete,
        bulkUpdateVisibility,
        deleteProduct,
        reorderProducts,
        restorePrices,
        salesUnavailable,
        retrySales,
    } = useProductsCrud({ withSales: true });
    const recomputeInventory = useRecomputeInventoryMutation();
    const [isStockCountOpen, setIsStockCountOpen] = useState(false);
    // The database enforces these (RLS + RPC checks); the UI only hides what
    // the role can't do so nobody taps a button that is bound to fail.
    const { can } = usePermission();
    const canEditProducts = can(PERMISSIONS.EDIT_PRODUCTS);
    const canManageProducts = can(PERMISSIONS.MANAGE_PRODUCTS);
    // Members without cost access get no cost on a copy, as in the editor save path.
    const canSeeCost = canManageProducts || can(PERMISSIONS.VIEW_FINANCIALS);
    const { revealed: showFinancials } = useFinancialVisibility();

    const { data: categories } = useCategoriesQuery();
    const { data: categoryMemberships } = useCategoryMembershipsQuery();
    // Products in each curated collection, so the category filter shows what
    // the Categories tab counts and the storefront lists.
    const curatedIdsByCategory = useMemo(() => {
        const map = new Map<string, Set<string>>();
        for (const m of categoryMemberships ?? []) {
            const set = map.get(m.category_id) ?? new Set<string>();
            set.add(m.product_id);
            map.set(m.category_id, set);
        }
        return map;
    }, [categoryMemberships]);
    const categoriesMap = useMemo(() => {
        if (!categories) return new Map<string, string>();
        return new Map(categories.map((c) => [c.id, c.name]));
    }, [categories]);

    // Store state
    const storedViewMode = useProductStore((s) => s.viewMode);
    // The margin heatmap is built from cost, which only admins see.
    // It is also Business's advanced analytics (analytics.pro).
    const analyticsPro = usePlanFeature("analytics.pro");
    const mayView = storedViewMode === "heatmap" ? canManageProducts && analyticsPro.allowed : storedViewMode !== "sheet" || canEditProducts;
    const viewMode = mayView ? storedViewMode : "grid";
    const setViewMode = useProductStore((s) => s.setViewMode);
    const sortBy = useProductStore((s) => s.sortBy);
    const sortReversed = useProductStore((s) => s.sortReversed);
    const showInsights = useProductStore((s) => s.showInsights);
    const setShowInsights = useProductStore((s) => s.setShowInsights);
    const setSortBy = useProductStore((s) => s.setSortBy);
    const gridDensity = useProductStore((s) => s.gridDensity);
    const gridGroupByCategory = useProductStore((s) => s.gridGroupByCategory);
    const selectedIds = useProductStore((s) => s.selectedIds);
    const toggleSelection = useProductStore((s) => s.toggleSelection);
    const selectAll = useProductStore((s) => s.selectAll);
    const clearSelection = useProductStore((s) => s.clearSelection);
    const selectRange = useProductStore((s) => s.selectRange);
    const lastSelectedRef = useRef<string | null>(null);

    // Local UI State (not persisted)
    const { t, language } = useLanguage();
    const searchParams = useSearchParams();
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState("");
    const tabParam = searchParams?.get("tab");
    const activeTab: ProductsTab = PRODUCTS_TABS.find((tab) => tab === tabParam) ?? "products";
    const [advancedFilters, setAdvancedFilters] = useState<FilterValues | null>(null);
    // ?search=<name>: the top search opens the list on one product.
    useLinkedProductSearch(searchParams, (search, filters) => {
        setSearchQuery(search);
        setAdvancedFilters(filters);
    });
    // Here before the first tap on a checkbox, a chip or a menu line.
    useWarmWhenQuiet(loadBulkActionsBar);
    useWarmWhenQuiet(loadCategoryCombobox);
    useWarmWhenQuiet(loadProductDeleteDialog);
    useWarmWhenQuiet(loadStockCountDialog);
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const [isFilterStuck, setIsFilterStuck] = useState(false);
    const filterSentinelRef = useRef<HTMLDivElement>(null);
    const { ref: toolbarRef, height: toolbarHeight } = useBorderBoxHeight<HTMLDivElement>();
    const urlSyncInitialized = useRef(false);
    const writtenFilterParams = useRef(new Set<string>());

    useEffect(() => {
        const el = filterSentinelRef.current;
        if (!el) return;
        const obs = new IntersectionObserver(
            ([entry]) => setIsFilterStuck(!entry.isIntersecting),
            { threshold: 0, rootMargin: "0px 0px 0px 0px" }
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, [activeTab]);

    // Product IDs for the currently selected tag filter
    const { tenantId } = useAuth();
    const selectedTagId = advancedFilters?.tagId ?? null;
    const { data: tagMemberIds } = useQuery<Set<string>>({
        queryKey: ["product-tag-members", tenantId, selectedTagId],
        queryFn: async () => {
            if (!selectedTagId || !tenantId) return new Set<string>();
            const { data, error } = await supabase
                .from("product_tag_assignments")
                .select("product_id")
                .eq("tag_id", selectedTagId);
            if (error) throw error;
            return new Set((data ?? []).map((r: { product_id: string }) => r.product_id));
        },
        enabled: !!selectedTagId && !!tenantId,
        staleTime: 60 * 1000,
    });

    // URL → state: ?view=<mode> once on mount, ?filters=<base64 json> on mount
    // and again when a link inside the page (Categories: "no category") brings
    // new ones. Values this page wrote itself are skipped, so a slow URL update
    // never undoes a newer filter.
    useEffect(() => {
        if (!searchParams) return;
        if (!urlSyncInitialized.current) {
            urlSyncInitialized.current = true;
            const viewParam = searchParams.get("view");
            const validViews: readonly ViewMode[] = ["grid", "list", "category", "kanban", "heatmap", "sheet"];
            const requestedView = validViews.find((view) => view === viewParam);
            if (requestedView) setViewMode(requestedView);
        }
        const filterParam = searchParams.get("filters");
        if (filterParam && !writtenFilterParams.current.has(filterParam)) {
            const decoded = parseFilterParam(filterParam);
            if (decoded) setAdvancedFilters(decoded);
        }
    }, [searchParams, setViewMode]);

    // state → URL sync (viewMode + advancedFilters)
    useEffect(() => {
        if (!urlSyncInitialized.current) return;
        const currentQuery = searchParams?.toString() ?? "";
        const params = new URLSearchParams(currentQuery);
        if (viewMode && viewMode !== "grid") {
            params.set("view", viewMode);
        } else {
            params.delete("view");
        }
        if (advancedFilters) {
            const encoded = btoa(JSON.stringify(advancedFilters));
            writtenFilterParams.current.add(encoded);
            params.set("filters", encoded);
        } else {
            params.delete("filters");
        }
        // Applied by now (useLinkedProductSearch): dropped, so the same link works again.
        params.delete("search");
        const targetQuery = params.toString();
        if (targetQuery === currentQuery) return;
        router.replace(targetQuery ? `?${targetQuery}` : window.location.pathname, { scroll: false });
    }, [viewMode, advancedFilters, router, searchParams]);

    // Filter and sort products — memoized with stable deps
    // Filler products are catalogue depth, not shelf stock. They stay out of the
    // main list the way supplies do — but behind a toggle rather than for good,
    // and a search always reaches them so looking one up by name still works.
    const [showFiller, setShowFiller] = useState(false);

    const fillerCount = useMemo(() => countFiller(products), [products]);

    const filteredProducts = useMemo(() => {
        let result = products;

        // Text search
        if (searchQuery) {
            const query = normalizeArabicText(searchQuery);
            const matches = (value: string | null | undefined) => !!value && normalizeArabicText(value).includes(query);
            // Every name a product goes by (same set as the top-bar search):
            // order cards show the short name or the imported alias, and that
            // is what gets typed. Description is left out: long marketing
            // text matched generic words like عطر on every product.
            result = result.filter((product) =>
                matches(product.name) ||
                matches(product.short_name) ||
                matches(product.sku) ||
                matches(product.barcode) ||
                !!product.lightfunnels_aliases?.some(matches)
            );
        }

        // Advanced filters
        if (advancedFilters) {
            if (advancedFilters.priceMin !== null) {
                result = result.filter((p) => p.price >= advancedFilters.priceMin!);
            }
            if (advancedFilters.priceMax !== null) {
                result = result.filter((p) => p.price <= advancedFilters.priceMax!);
            }
            if (advancedFilters.salesMin !== null) {
                result = result.filter((p) => (p.times_sold || 0) >= advancedFilters.salesMin!);
            }
            if (advancedFilters.salesMax !== null) {
                result = result.filter((p) => (p.times_sold || 0) <= advancedFilters.salesMax!);
            }
            const { revenueMin, revenueMax } = advancedFilters;
            if (revenueMin !== null) {
                result = result.filter((p) => (p.total_revenue || 0) >= revenueMin);
            }
            if (revenueMax !== null) {
                result = result.filter((p) => (p.total_revenue || 0) <= revenueMax);
            }
            if (advancedFilters.stockStatus !== "all") {
                result = result.filter((p) => getStockStatus(p) === advancedFilters.stockStatus);
            }
            if (!advancedFilters.showArchived) {
                result = result.filter((p) => !p.is_archived);
            }
            if (advancedFilters.categoryId === NO_CATEGORY) {
                const curated = new Set((categoryMemberships ?? []).map((m) => m.product_id));
                result = result.filter((p) => !p.category_id && !curated.has(p.id));
            } else if (advancedFilters.categoryId) {
                const categoryId = advancedFilters.categoryId;
                const curated = curatedIdsByCategory.get(categoryId);
                result = result.filter((p) => p.category_id === categoryId || !!curated?.has(p.id));
            }
            if (advancedFilters.visibility === "visible") {
                result = result.filter((p) => p.is_visible);
            } else if (advancedFilters.visibility === "hidden") {
                result = result.filter((p) => !p.is_visible);
            }
            if (advancedFilters.productType) {
                result = result.filter((p) => p.product_type === advancedFilters.productType);
            }
            if (advancedFilters.hasVariants === "yes") {
                result = result.filter((p) => !!p.variants?.length);
            } else if (advancedFilters.hasVariants === "no") {
                result = result.filter((p) => !p.variants?.length);
            }
            if (advancedFilters.missingCost) {
                result = result.filter(hasStockWithoutCost);
            }
            if (advancedFilters.tagId) {
                // Until the tag's members load (or if that fails) show none, not everything.
                result = result.filter((p) => tagMemberIds?.has(p.id) ?? false);
            }
        } else {
            result = result.filter((p) => !p.is_archived);
        }

        // Hide supplies from the main products view
        result = result.filter((p) => !p.is_supply);

        // Collapse filler unless asked for — or unless a search is running, in
        // which case hiding a name the user just typed would be a lie. The "no
        // cost yet" and "no category" filters are to-do lists (the page that
        // links to them counts filler too), so they show every product they matched.
        const isTodo = !!advancedFilters?.missingCost || advancedFilters?.categoryId === NO_CATEGORY;
        result = applyFillerVisibility(result, { showFiller, searching: !!searchQuery || isTodo });

        // Margin is cost: someone who can't see cost never gets a list ordered by it.
        const by = sortBy === "margin" && !canSeeCost ? "sales" : sortBy;
        return sortProducts(result, { by, reversed: sortReversed, locale: language });
    }, [products, searchQuery, sortBy, sortReversed, canSeeCost, advancedFilters, tagMemberIds, showFiller, curatedIdsByCategory, categoryMemberships, language]);

    // A selection never outlives what is on screen: bulk price, archive and
    // delete act on the selected ids, so one hidden by a search or filter
    // would be changed without being seen.
    useEffect(() => {
        if (selectedIds.size === 0) return;
        const visible = new Set(filteredProducts.map((p) => p.id));
        const kept = Array.from(selectedIds).filter((id) => visible.has(id));
        if (kept.length !== selectedIds.size) selectAll(kept);
    }, [filteredProducts, selectedIds, selectAll]);

    // Calculate stats — separate memo from filtering
    const stats = useMemo(() => {
        const activeProducts = products.filter((p) => !p.is_archived && !p.is_supply);
        const totalProducts = activeProducts.length;
        const totalSold = activeProducts.reduce((sum, p) => sum + (p.times_sold || 0), 0);
        const totalRevenue = activeProducts.reduce((sum, p) => sum + (p.total_revenue || 0), 0);
        // Revenue per unit: per-product order counts overlap (one order, several
        // products), so a store-wide per-order average cannot be summed from them.
        const avgUnitPrice = totalSold > 0 ? Math.round(totalRevenue / totalSold) : 0;
        const bestSeller = [...activeProducts].sort((a, b) => (b.times_sold || 0) - (a.times_sold || 0))[0] || null;

        return { totalProducts, totalSold, totalRevenue, avgUnitPrice, bestSeller };
    }, [products]);

    // Stable callback refs for child components
    const handleAddProduct = useCallback(() => {
        router.push("/products/new");
    }, [router]);

    const handleAddSupply = useCallback(() => {
        router.push("/products/new?supply=1");
    }, [router]);

    // A click on a product opens its page; members without products.edit see it read-only.
    const handleEditProduct = useCallback((product: Product) => {
        router.push(`/products/${product.id}/edit`);
    }, [router]);

    const reportWriteError = useCallback((err: unknown) => {
        toast.error(t(productWriteErrorKey(err)));
    }, [t]);

    const handleDuplicateProduct = useCallback(async (product: Product) => {
        let newProduct: Product;
        // The list row has no description: read it so the copy keeps it.
        let description: string | undefined;
        try {
            description = tenantId
                ? (await productRepository.findDetails(tenantId, [product.id])).get(product.id)?.description
                : undefined;
        } catch {
            toast.error(t("products.duplicateFailedRead"));
            return;
        }
        const takenSkus = new Set(products.flatMap((p) => (p.sku ? [p.sku] : [])));
        const takenSlugs = new Set(products.flatMap((p) => (p.slug ? [p.slug] : [])));
        try {
        newProduct = await addProduct({
            name: t("products.ed.copyOf", { name: product.name }),
            sku: product.sku ? uniqueCopyValue(product.sku, takenSkus) : undefined,
            description,
            price: product.price,
            compare_at_price: product.compare_at_price || undefined,
            ...(canSeeCost && { cost: product.cost }),
            stock_quantity: 0,
            low_stock_threshold: product.low_stock_threshold,
            image_url: product.image_url,
            tag_color: product.tag_color,
            is_supply: product.is_supply,
            slug: product.slug ? uniqueCopyValue(product.slug, takenSlugs) : undefined,
            is_visible: false,
            display_order: product.display_order,
            category_id: product.category_id,
            website_price: product.website_price,
            short_description: product.short_description || undefined,
            product_type: product.product_type,
        });
        } catch (err) {
            reportWriteError(err);
            return;
        }
        router.push(`/products/${newProduct.id}/edit`);
    }, [addProduct, products, router, reportWriteError, t, canSeeCost, tenantId]);

    // Delete (one product or a selection) opens the impact dialog first.
    const [deleteTargets, setDeleteTargets] = useState<Product[]>([]);
    const handleDeleteProduct = useCallback((product: Product) => setDeleteTargets([product]), []);

    const handleRestore = useCallback(async (id: string) => {
        try {
            await restoreProduct(id);
        } catch (err) {
            reportWriteError(err);
        }
    }, [restoreProduct, reportWriteError]);

    // Archive (card menu or a swipe on mobile) hides the product from the
    // store at once, so it always says so and offers the way back.
    const handleArchive = useCallback(async (id: string) => {
        try {
            await archiveProduct(id);
        } catch (err) {
            reportWriteError(err);
            return;
        }
        toast({
            title: t("products.archived"),
            variant: "success",
            duration: 8000,
            action: {
                label: t("products.bulk.undo"),
                onClick: () => { void handleRestore(id); },
            },
        });
    }, [archiveProduct, reportWriteError, handleRestore, t]);

    const handleReorder = useCallback(async (updates: { id: string; display_order: number }[]) => {
        try {
            await reorderProducts(updates);
            toast.success(t("products.reorderSuccess"));
        } catch (err) {
            reportWriteError(err);
        }
    }, [reorderProducts, reportWriteError, t]);

    const handleVisibilityToggle = useCallback(async (product: Product) => {
        try {
            await updateProduct(product.id, { is_visible: !product.is_visible });
        } catch (err) {
            reportWriteError(err);
        }
    }, [updateProduct, reportWriteError]);

    // Shift-click range selection over the currently visible filtered list.
    const handleToggleSelection = useCallback((id: string, event?: React.MouseEvent) => {
        if (event?.shiftKey && lastSelectedRef.current && lastSelectedRef.current !== id) {
            const lastIdx = filteredProducts.findIndex((p) => p.id === lastSelectedRef.current);
            const currIdx = filteredProducts.findIndex((p) => p.id === id);
            if (lastIdx !== -1 && currIdx !== -1) {
                const [from, to] = [Math.min(lastIdx, currIdx), Math.max(lastIdx, currIdx)];
                selectRange(filteredProducts.slice(from, to + 1).map((p) => p.id));
                lastSelectedRef.current = id;
                return;
            }
        }
        toggleSelection(id);
        lastSelectedRef.current = id;
    }, [filteredProducts, selectRange, toggleSelection]);

    // Selection handlers
    const allSelected = selectedIds.size > 0 && selectedIds.size === filteredProducts.length;
    const handleSelectAll = useCallback(() => {
        if (selectedIds.size === filteredProducts.length) {
            clearSelection();
        } else {
            selectAll(filteredProducts.map((p) => p.id));
        }
    }, [selectedIds.size, filteredProducts, selectAll, clearSelection]);

    // Bulk action handlers. The bar reports success (with its own undo
    // countdown for archive) or the failure, so these only do the work and let
    // a failed write reject.
    // Kilos, and sizes with prices of their own, are priced on the product's page.
    const selectedForPrice = useMemo(
        () => products.filter((p) => selectedIds.has(p.id) && !onOwnPage(p, "price")),
        [products, selectedIds],
    );

    // What a bulk price would also change, shown before Apply.
    const describeBulkPrice = useCallback((newPrice: number, alsoWebsite: boolean) => ({
        clearsCompareAt: selectedForPrice.filter((p) => clearsCompareAt(p, newPrice, alsoWebsite)).length,
        keepsStorePrice: selectedForPrice.filter((p) => p.website_price != null && p.website_price !== newPrice).length,
        // Cost is absent for members who can't see it, so they get no warning.
        belowCostNames: selectedForPrice.filter((p) => p.cost != null && p.cost > 0 && newPrice < p.cost).map((p) => p.name),
        leftOut: selectedIds.size - selectedForPrice.length,
    }), [selectedForPrice, selectedIds.size]);

    const handleBulkUpdatePrice = useCallback(async (newPrice: number, { alsoWebsite }: { alsoWebsite: boolean }) => {
        // Kept for the Undo toast: each product's own price, "was" price and website price.
        const previous = selectedForPrice.map((p) => ({
            id: p.id,
            price: p.price,
            compare_at_price: p.compare_at_price ?? null,
            website_price: p.website_price ?? null,
            currentPrice: newPrice,
            restoreCompareAt: clearsCompareAt(p, newPrice, alsoWebsite),
            restoreWebsite: alsoWebsite && p.website_price != null,
            withSizes: movesSizes(p),
        }));
        await bulkUpdatePrices(
            selectedForPrice.map((p) => ({
                id: p.id,
                clearCompareAt: clearsCompareAt(p, newPrice, alsoWebsite),
                clearWebsitePrice: alsoWebsite && p.website_price != null,
                withSizes: movesSizes(p),
            })),
            newPrice,
        );
        lastUndoableRef.current = { kind: "price", previous };
        clearSelection();
    }, [selectedForPrice, bulkUpdatePrices, clearSelection]);

    // The one bulk action the Undo toast reverses: archive, show, hide or price.
    const lastUndoableRef = useRef<
        | { kind: "archive"; ids: string[] }
        | { kind: "visibility"; previous: { id: string; was_visible: boolean }[] }
        | { kind: "price"; previous: Parameters<typeof restorePrices>[0] }
        | null
    >(null);

    const handleBulkArchiveUndo = useCallback(async () => {
        const last = lastUndoableRef.current;
        if (!last) return;
        if (last.kind === "archive") {
            if (last.ids.length > 0) await bulkRestore(last.ids);
        } else if (last.kind === "price") {
            await restorePrices(last.previous);
        } else {
            // Restore each product's own earlier visibility, not one blanket value.
            const wasVisible = last.previous.filter((p) => p.was_visible).map((p) => p.id);
            const wasHidden = last.previous.filter((p) => !p.was_visible).map((p) => p.id);
            if (wasVisible.length > 0) await bulkUpdateVisibility(wasVisible, true);
            if (wasHidden.length > 0) await bulkUpdateVisibility(wasHidden, false);
        }
        lastUndoableRef.current = null;
    }, [bulkRestore, bulkUpdateVisibility, restorePrices]);

    const handleBulkArchive = useCallback(async () => {
        const ids = Array.from(selectedIds);
        await bulkArchive(ids);
        lastUndoableRef.current = { kind: "archive", ids };
        clearSelection();
    }, [selectedIds, bulkArchive, clearSelection]);

    const handleBulkDelete = useCallback(() => {
        setDeleteTargets(products.filter((p) => selectedIds.has(p.id)));
    }, [products, selectedIds]);

    const confirmDelete = useCallback(async (targets: Product[]) => {
        try {
            if (targets.length === 1) {
                await deleteProduct(targets[0].id);
                toast.success(t("products.deleted"));
            } else {
                await bulkDelete(targets.map((p) => p.id));
                toast.success(t("products.bulk.deleteSuccess", { count: targets.length }));
                clearSelection();
            }
        } catch (err) {
            reportWriteError(err);
        }
    }, [deleteProduct, bulkDelete, clearSelection, reportWriteError, t]);

    const archiveInsteadOfDelete = useCallback(async (targets: Product[]) => {
        if (targets.length === 1) {
            await handleArchive(targets[0].id);
            return;
        }
        const ids = targets.map((p) => p.id);
        try {
            await bulkArchive(ids);
            lastUndoableRef.current = { kind: "archive", ids };
            toast.success(t("products.bulk.archiveSuccess", { count: ids.length }));
            clearSelection();
        } catch (err) {
            reportWriteError(err);
        }
    }, [handleArchive, bulkArchive, clearSelection, reportWriteError, t]);

    const handleBulkShow = useCallback(async () => {
        const ids = Array.from(selectedIds);
        const previous = products
            .filter((p) => selectedIds.has(p.id))
            .map((p) => ({ id: p.id, was_visible: p.is_visible !== false }));
        await bulkUpdateVisibility(ids, true);
        lastUndoableRef.current = { kind: "visibility", previous };
        clearSelection();
    }, [selectedIds, products, bulkUpdateVisibility, clearSelection]);

    const handleBulkHide = useCallback(async () => {
        const ids = Array.from(selectedIds);
        const previous = products
            .filter((p) => selectedIds.has(p.id))
            .map((p) => ({ id: p.id, was_visible: p.is_visible !== false }));
        await bulkUpdateVisibility(ids, false);
        lastUndoableRef.current = { kind: "visibility", previous };
        clearSelection();
    }, [selectedIds, products, bulkUpdateVisibility, clearSelection]);

    // The list has no descriptions; an export reads them for its own rows only.
    const withDescriptions = useCallback(async (rows: Product[]): Promise<Product[] | null> => {
        if (!tenantId) return null;
        try {
            const details = await productRepository.findDetails(tenantId, rows.map((p) => p.id));
            return rows.map((p) => ({ ...p, ...details.get(p.id) }));
        } catch {
            toast.error(t("products.export.failed"));
            return null;
        }
    }, [tenantId, t]);

    const handleBulkExport = useCallback(async () => {
        const rows = await withDescriptions(products.filter((p) => selectedIds.has(p.id)));
        if (!rows) return;
        exportToCSV(rows, "selected-products", canSeeCost, { t, locale: language });
        clearSelection();
    }, [products, selectedIds, clearSelection, canSeeCost, t, language, withDescriptions]);

    // Export handlers
    const handleExportCSV = useCallback(async () => {
        const rows = await withDescriptions(filteredProducts);
        if (rows) exportToCSV(rows, "products", canSeeCost, { t, locale: language });
    }, [filteredProducts, canSeeCost, t, language, withDescriptions]);

    const handleExportExcel = useCallback(async () => {
        const rows = await withDescriptions(filteredProducts);
        if (rows) exportToExcel(rows, "products", canSeeCost, { t, locale: language });
    }, [filteredProducts, canSeeCost, t, language, withDescriptions]);

    const handlePrintReport = useCallback(() => {
        printProductReport(filteredProducts, canSeeCost, { t, locale: language });
    }, [filteredProducts, canSeeCost, t, language]);

    // Keyboard chord: G then {G|L|C|K|H} to switch view mode
    useEffect(() => {
        let pendingG = false;
        let pendingGTimer: ReturnType<typeof setTimeout> | null = null;

        const resetChord = () => {
            pendingG = false;
            if (pendingGTimer) {
                clearTimeout(pendingGTimer);
                pendingGTimer = null;
            }
        };

        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
            const target = e.target as HTMLElement;
            if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable) return;
            const key = e.key.toLowerCase();

            if (pendingG) {
                const chord: Record<string, typeof viewMode> = {
                    g: "grid",
                    l: "list",
                    c: "category",
                    k: "kanban",
                    h: "heatmap",
                };
                const next = chord[key];
                if (next) {
                    e.preventDefault();
                    setViewMode(next);
                }
                resetChord();
                return;
            }

            if (key === "g") {
                pendingG = true;
                pendingGTimer = setTimeout(resetChord, 1000);
            }
        };

        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            resetChord();
        };
    }, [setViewMode, viewMode]);

    // Keyboard shortcut: Alt+Arrow to reorder selected product
    useEffect(() => {
        if (sortBy !== "displayOrder" || selectedIds.size !== 1) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
            const target = e.target as HTMLElement;
            if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;

            e.preventDefault();
            const selectedId = Array.from(selectedIds)[0];
            const currentIndex = filteredProducts.findIndex((p) => p.id === selectedId);
            if (currentIndex === -1) return;

            const newIndex = e.key === "ArrowUp"
                ? Math.max(0, currentIndex - 1)
                : Math.min(filteredProducts.length - 1, currentIndex + 1);

            if (newIndex === currentIndex) return;

            const reordered = [...filteredProducts];
            const [moved] = reordered.splice(currentIndex, 1);
            reordered.splice(newIndex, 0, moved);

            const minIdx = Math.min(currentIndex, newIndex);
            const maxIdx = Math.max(currentIndex, newIndex);
            const updates: { id: string; display_order: number }[] = [];
            for (let i = minIdx; i <= maxIdx; i++) {
                updates.push({ id: reordered[i].id, display_order: i });
            }
            handleReorder(updates);
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [sortBy, selectedIds, filteredProducts, handleReorder]);

    useDropFirstText(!loading && !pending);

    if (loading || (pending && !error)) {
        return (
            <div className="bidi-text min-h-screen bg-[var(--background)]" aria-busy="true" aria-label={t("products.loading")}>
                <ProductsPageSkeleton />
            </div>
        );
    }

    // A list already on the screen stays there when only its refresh fails.
    if (error && products.length === 0) {
        return (
            <div className="bidi-text min-h-screen flex items-center justify-center">
                <div className="pastel-card max-w-md p-8 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/10">
                        <AlertTriangle className="h-7 w-7 text-rose-600 dark:text-rose-400" aria-hidden />
                    </div>
                    <h2 className="mb-2 text-xl font-bold text-foreground">{t("products.errorTitle")}</h2>
                    <p dir="auto" className="mb-5 text-sm text-muted-foreground">{t("products.editor.loadFailedHint")}</p>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="px-6 py-3 bg-[var(--ink)] text-white rounded-xl font-medium hover:opacity-90 transition-all"
                    >
                        {t("products.editor.retry")}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <>
            <div className={cn("bidi-text min-h-screen p-6 max-md:px-4 max-md:pt-1 md:p-8", selectedIds.size > 0 && "pb-32 md:pb-32")}>
                <div className="space-y-6">
                    {/* Page Header: the other tabs carry their own (ProductsTabHeader). */}
                    {activeTab === "products" && (
                    <div
                        className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 lg:gap-6 flex-wrap"
                    >
                        <div className="min-w-0 flex-1 space-y-3">
                            <h1 className="text-2xl md:text-3xl xl:text-4xl font-bold text-foreground tracking-tight flex items-center gap-3 flex-wrap max-md:hidden">
                                <Package className="w-7 h-7 xl:w-8 xl:h-8 shrink-0" />
                                <span className="truncate">{t("products.title")}</span>
                            </h1>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {filteredProducts.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleSelectAll}
                                        aria-pressed={allSelected}
                                        className={cn(
                                            "flex h-10 items-center gap-2 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                                            allSelected
                                                ? "border-transparent bg-[var(--ink)] text-white"
                                                : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-[var(--background)]"
                                        )}
                                    >
                                        {allSelected
                                            ? <CheckSquare className="h-4 w-4" aria-hidden />
                                            : <Square className="h-4 w-4 text-muted-foreground" aria-hidden />}
                                        {t(allSelected ? "products.selection.deselectAll" : "products.selection.selectAll")}
                                    </button>
                                )}

                                {/* Count Pill — orders-style glass pill */}
                                <div className="flex h-10 items-center gap-2 px-2.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] whitespace-nowrap">
                                    <Package className="w-4 h-4 text-muted" aria-hidden />
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-lg font-bold text-foreground leading-none tabular-nums">
                                            {formatCount(stats.totalProducts)}
                                        </span>
                                        <span className="text-xs font-medium text-[var(--foreground-muted)]">
                                            {t("nav.products")}
                                        </span>
                                    </div>
                                </div>

                                {/* Units sold pill */}
                                <div className="flex h-10 items-center gap-2 px-2.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] whitespace-nowrap">
                                    <ShoppingCart className="w-4 h-4 text-muted" aria-hidden />
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-lg font-bold text-foreground leading-none tabular-nums">
                                            {salesUnavailable ? "—" : formatCount(stats.totalSold)}
                                        </span>
                                        <span className="text-xs font-medium text-[var(--foreground-muted)]">
                                            {t("products.sold")}
                                        </span>
                                        {salesUnavailable && (
                                            <button
                                                type="button"
                                                onClick={retrySales}
                                                className="text-xs font-medium text-rose-600 dark:text-rose-400 underline underline-offset-2"
                                            >
                                                {t("products.salesUnavailableRetry")}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Total revenue pill (masked via RevealToggle) */}
                                <div className="flex h-10 items-center gap-2 px-2.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] whitespace-nowrap">
                                    <DollarSign className="w-4 h-4 text-muted" aria-hidden />
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-lg font-bold text-foreground leading-none tabular-nums">
                                            {salesUnavailable ? "—" : maskIQD(stats.totalRevenue, showFinancials)}
                                        </span>
                                        <span className="text-xs font-medium text-[var(--foreground-muted)]">
                                            {t("products.revenue")}
                                        </span>
                                        <RevealToggle className="text-muted-foreground hover:text-foreground" />
                                    </div>
                                </div>

                                {/* Avg price per unit sold (masked via RevealToggle) */}
                                <div className="flex h-10 items-center gap-2 px-2.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] whitespace-nowrap">
                                    <TrendingUp className="w-4 h-4 text-muted" aria-hidden />
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-lg font-bold text-foreground leading-none tabular-nums">
                                            {salesUnavailable ? "—" : maskIQD(stats.avgUnitPrice, showFinancials)}
                                        </span>
                                        <span className="text-xs font-medium text-[var(--foreground-muted)]">
                                            {t("products.avgUnitPrice")}
                                        </span>
                                    </div>
                                </div>

                            </div>
                        </div>

                        {/* Phones only: the camera page (components/mobile/product-photos). */}
                        {canEditProducts && (
                            <QuietLink
                                href="/products/photos"
                                className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white md:hidden"
                            >
                                <Camera className="h-6 w-6" aria-hidden />
                                {t("photos.open")}
                            </QuietLink>
                        )}

                        <div className="flex items-center gap-3 flex-wrap shrink-0">
                            <ExportMenu
                                onExportCSV={handleExportCSV}
                                onExportExcel={handleExportExcel}
                                onPrintReport={handlePrintReport}
                            />
                            {canManageProducts && (
                            <button
                                onClick={() => recomputeInventory.mutate(undefined, {
                                    onSuccess: () => toast.success(t("products.tools.recalculateDone")),
                                    onError: reportWriteError,
                                })}
                                disabled={recomputeInventory.isPending}
                                className={cn(
                                    // Maintenance tool: kept quiet (icon only) next to the daily actions.
                                    "flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-muted hover:text-foreground hover:bg-[var(--background)] transition-all",
                                    recomputeInventory.isPending && "opacity-50 cursor-not-allowed"
                                )}
                                title={t("products.tools.recalculateHint")}
                                aria-label={t("products.tools.recalculate")}
                            >
                                <RefreshCw className={cn("w-4 h-4", recomputeInventory.isPending && "animate-spin")} />
                            </button>
                            )}
                            {canEditProducts && (
                            <button data-guide="stock-count"
                                onClick={() => setIsStockCountOpen(true)}
                                className="flex h-11 items-center gap-2 px-4 rounded-xl font-medium border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-[var(--background)] transition-all"
                                title={t("products.count.description")}
                            >
                                <ClipboardList className="w-4 h-4" />
                                {t("products.tools.count")}
                            </button>
                            )}
                            {canEditProducts && (
                            <button
                                onClick={handleAddProduct}
                                data-guide="products-add"
                                className="flex h-11 items-center gap-2 px-5 bg-[var(--ink)] text-white rounded-xl font-medium hover:opacity-90 transition-all shadow-lg"
                            >
                                <Plus className="w-5 h-5" />
                                {t("products.addProduct")}
                            </button>
                            )}
                        </div>
                    </div>
                    )}

                    {/* Mobile Tabs */}
                    <div className="md:hidden flex bg-[var(--background)] p-1 rounded-2xl border border-[var(--card-border)] w-fit max-w-full overflow-x-auto scrollbar-hide">
                        {PRODUCTS_TABS.map((tab) => (
                            <button
                                key={tab}
                                onClick={() => router.push(tab === "products" ? FULL_PRODUCTS_HREF : `/products?tab=${tab}`)}
                                className={cn(
                                    "px-6 py-2.5 rounded-xl font-medium text-sm transition-all relative flex items-center gap-2 whitespace-nowrap",
                                    activeTab === tab
                                        ? "bg-[var(--card-bg)] text-foreground shadow-sm"
                                        : "text-muted hover:text-foreground hover:bg-[var(--card-bg)]/50"
                                )}
                            >
                                {t(`products.tabs.${tab}`)}
                                {tab === "supplies" && <PlanTabLock feature="stock.pro" />}
                            </button>
                        ))}
                    </div>

                    {activeTab === "categories" && <CategoriesTabV2 />}
                    {activeTab === "parts" && <PagePartsTab />}
                    {activeTab === "attributes" && <AttributesTab />}
                    {activeTab === "stock" && <StockTab />}
                    {activeTab === "supplies" && (
                        // Internal supplies (packaging and the like) are a Business tool (stock.pro).
                        <PlanGate feature="stock.pro">
                            <SuppliesTab onEdit={handleEditProduct} onAdd={handleAddSupply} />
                        </PlanGate>
                    )}

                    {activeTab === "products" && (
                        <div className="space-y-6">
                            {/* Start's product cap: a meter from 80%, the limit card at the cap. */}
                            <ProductCapCard />
                            {/* Low Stock Alert */}
                            <LowStockAlert
                                products={products}
                                onViewProduct={handleEditProduct}
                                onShowInList={(stockStatus) =>
                                    setAdvancedFilters({ ...(advancedFilters ?? EMPTY_ADVANCED_FILTERS), stockStatus })
                                }
                            />

                            <CopiedPiecesStrip products={products} />
                            <CostRiseStrip products={products} />

                            {/* Forecasting Cards — folded by default so the products come first */}
                            <button
                                type="button"
                                onClick={() => setShowInsights(!showInsights)}
                                aria-expanded={showInsights}
                                className="flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground transition-colors"
                            >
                                {showInsights ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                {t(showInsights ? "products.insights.hide" : "products.insights.show")}
                            </button>
                            {showInsights && (
                            <motion.div
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.2 }}
                            >
                                <ForecastingCards
                                    products={products}
                                    onDrillDown={() => setSortBy("revenue")}
                                />
                            </motion.div>
                            )}

                            {/* Sentinel — flips isFilterStuck when the sticky filter reaches top */}
                            <div ref={filterSentinelRef} aria-hidden className="h-px -mb-6" />

                            {/* Filters & Search Bar — sticky primary toolbar (constant height, no layout shift) */}
                            <div ref={toolbarRef} className="sticky top-0 z-(--z-page-sticky) mb-3 pt-3 pb-3 bg-background/85 backdrop-blur-md rounded-b-2xl">
                            <div
                                className={cn(
                                    "pastel-card px-5 py-3 transition-shadow duration-200",
                                    isFilterStuck ? "shadow-xl" : "shadow-none"
                                )}
                            >
                                <div className="flex flex-col lg:flex-row gap-3">
                                    {/* Search */}
                                    <div className="relative flex-1">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" aria-hidden />
                                        <input
                                            type="text"
                                            dir="auto"
                                            placeholder={t("products.searchPlaceholder")}
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="block h-10 w-full pl-12 pr-10 text-left text-sm bg-[var(--background)] border border-[var(--card-border)] rounded-2xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] focus:border-transparent transition-all"
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => setSearchQuery("")}
                                                aria-label={t("products.clearSearch")}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted hover:text-foreground hover:bg-[var(--card-bg)]"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3">
                                        {/* Advanced Filters — desktop dropdown */}
                                        <div className="hidden sm:block">
                                            <AdvancedFilters
                                                value={advancedFilters}
                                                onApply={setAdvancedFilters}
                                                onReset={() => setAdvancedFilters(null)}
                                                canSeeCost={canSeeCost}
                                            />
                                        </div>

                                        {/* Advanced Filters — mobile bottom sheet trigger */}
                                        <button
                                            onClick={() => setIsMobileFilterOpen(true)}
                                            className="sm:hidden flex h-10 items-center gap-2 px-4 rounded-xl border bg-[var(--background)] border-[var(--card-border)] text-foreground hover:border-[var(--ink)] transition-all"
                                        >
                                            <Filter className="w-4 h-4" />
                                            <span className="font-medium">{t("products.filters.title")}</span>
                                        </button>

                                        {/* View Toggle */}
                                        <ViewModeSwitcher canSeeHeatmap={canManageProducts} canEdit={canEditProducts} />

                                        {/* Density + Group-by-category — card grid only */}
                                        {viewMode === "grid" && <DensityToggle />}

                                        <ProductSortSelect canSeeCost={canSeeCost} />
                                    </div>
                                </div>
                            </div>
                            </div>

                            {/* Active filter pills — scroll naturally below sticky filter bar */}
                            {advancedFilters && (
                                <ActiveFilterPills filters={advancedFilters} onChange={setAdvancedFilters} />
                            )}

                            {/* Filler group — one control for every view mode */}
                            {fillerCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowFiller(!showFiller)}
                                    disabled={!!searchQuery}
                                    aria-expanded={showFiller || !!searchQuery}
                                    className={cn(
                                        "w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl border transition-colors text-start",
                                        "bg-[var(--background)] border-[var(--card-border)]",
                                        searchQuery ? "opacity-60 cursor-default" : "hover:bg-[var(--card-bg)]"
                                    )}
                                >
                                    {showFiller || searchQuery
                                        ? <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                                        : <ChevronRight className="w-4 h-4 text-muted shrink-0" />}
                                    <Layers className="w-4 h-4 text-muted shrink-0" />
                                    <span className="flex-1 min-w-0">
                                        <span className="block text-sm font-semibold text-foreground truncate">
                                            {t("products.filler.group")} ({fillerCount})
                                        </span>
                                        <span className="block text-[11px] text-muted truncate">
                                            {searchQuery ? t("products.filler.shownBySearch") : t("products.filler.hint")}
                                        </span>
                                    </span>
                                    {!searchQuery && (
                                        <span className="text-xs font-semibold text-muted shrink-0">
                                            {showFiller ? t("products.filler.hide") : t("products.filler.show")}
                                        </span>
                                    )}
                                </button>
                            )}

                            {/* Products Grid/List — Virtualized */}
                            {products.length === 0 ? (
                                <div data-guide="products-empty">
                                    <ProductsFirstRunPreview onAddProduct={canEditProducts ? handleAddProduct : undefined} />
                                </div>
                            ) : filteredProducts.length === 0 ? (
                                <div className="pastel-card p-12 text-center">
                                    <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[var(--background)] flex items-center justify-center">
                                        <Package className="h-8 w-8 text-muted" />
                                    </div>
                                    <p className="text-lg font-medium text-foreground mb-1">{t("products.emptyState.title")}</p>
                                    <p className="text-sm text-muted mb-4">
                                        {t("products.emptyState.descFilter")}
                                    </p>
                                    {(searchQuery || advancedFilters) && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSearchQuery("");
                                                setAdvancedFilters(null);
                                            }}
                                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--card-border)] text-sm font-medium text-foreground hover:bg-[var(--background)] transition-colors"
                                        >
                                            {t("products.emptyState.clearFilters")}
                                        </button>
                                    )}
                                </div>
                            ) : viewMode === "grid" ? (
                                <VirtualizedProductGrid
                                    products={filteredProducts}
                                    selectedIds={selectedIds}
                                    categoriesMap={categoriesMap}
                                    onToggleSelection={handleToggleSelection}
                                    onViewDetails={handleEditProduct}
                                    onEdit={handleEditProduct}
                                    onArchive={handleArchive}
                                    onRestore={handleRestore}
                                    onDuplicate={handleDuplicateProduct}
                                    onDelete={canManageProducts ? handleDeleteProduct : undefined}
                                    onVisibilityToggle={handleVisibilityToggle}
                                    onReorder={sortBy === "displayOrder" && canEditProducts ? handleReorder : undefined}
                                    density={gridDensity}
                                    groupByCategory={gridGroupByCategory}
                                    categories={categories || []}
                                />
                            ) : viewMode === "list" ? (
                                <VirtualizedProductList
                                    products={filteredProducts}
                                    selectedIds={selectedIds}
                                    categoriesMap={categoriesMap}
                                    onToggleSelection={handleToggleSelection}
                                    onViewDetails={handleEditProduct}
                                    onEdit={handleEditProduct}
                                    onArchive={handleArchive}
                                    onRestore={handleRestore}
                                    onDuplicate={handleDuplicateProduct}
                                    onDelete={canManageProducts ? handleDeleteProduct : undefined}
                                    onVisibilityToggle={handleVisibilityToggle}
                                    onReorder={sortBy === "displayOrder" && canEditProducts ? handleReorder : undefined}
                                    stickyTop={toolbarHeight}
                                />
                            ) : viewMode === "category" ? (
                                <CategoryGroupedView
                                    products={filteredProducts}
                                    categories={categories || []}
                                    selectedIds={selectedIds}
                                    onToggleSelection={handleToggleSelection}
                                    onViewDetails={handleEditProduct}
                                    onEdit={handleEditProduct}
                                    onArchive={handleArchive}
                                    onRestore={handleRestore}
                                    onDuplicate={handleDuplicateProduct}
                                    onDelete={canManageProducts ? handleDeleteProduct : undefined}
                                    onVisibilityToggle={handleVisibilityToggle}
                                />
                            ) : viewMode === "kanban" ? (
                                <KanbanStockBoard
                                    products={filteredProducts}
                                    selectedIds={selectedIds}
                                    onViewDetails={handleEditProduct}
                                />
                            ) : viewMode === "heatmap" ? (
                                <MarginHeatmapView
                                    products={filteredProducts}
                                    onViewDetails={handleEditProduct}
                                />
                            ) : viewMode === "sheet" ? (
                                <ProductSheetView products={filteredProducts} stickyTop={toolbarHeight} />
                            ) : null}
                            <ProductSheetBar />
                        </div>
                    )}
                </div>
            </div>

            {/* Modals */}
            <ProductsStockCount
                open={isStockCountOpen}
                onOpenChange={setIsStockCountOpen}
                products={products}
            />

            <ProductsDeleteDialog
                products={deleteTargets}
                onOpenChange={(open) => { if (!open) setDeleteTargets([]); }}
                onArchive={archiveInsteadOfDelete}
                onDelete={confirmDelete}
            />

            {/* Bulk Actions Bar */}
            {activeTab === "products" && canEditProducts && (
                <ProductsBulkBar
                    selectedCount={selectedIds.size}
                    totalCount={filteredProducts.length}
                    selectedProductNames={products
                        .filter((p) => selectedIds.has(p.id))
                        .map((p) => p.name)}
                    onUpdatePrice={canManageProducts ? handleBulkUpdatePrice : undefined}
                    describePrice={describeBulkPrice}
                    onArchive={handleBulkArchive}
                    onExport={handleBulkExport}
                    onShowOnStore={handleBulkShow}
                    onHideFromStore={handleBulkHide}
                    onClearSelection={clearSelection}
                    onUndo={handleBulkArchiveUndo}
                    onDelete={canManageProducts ? handleBulkDelete : undefined}
                />
            )}

            {/* Mobile Filter Bottom Sheet */}
            <FilterBottomSheet
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                value={advancedFilters}
                onApply={setAdvancedFilters}
                onReset={() => setAdvancedFilters(null)}
            />
        </>
    );
}
