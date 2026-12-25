"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CloudAlert, SearchX, WifiOff } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PhonePullRefresh } from "@/components/mobile/shell/phone-pull-refresh";
import { StockQuickAdjust } from "@/components/products/stock-quick-adjust";
import { useOpening } from "@/hooks/use-first-text";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLinkedProductSearch } from "@/hooks/use-linked-product-search";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { usePermission } from "@/hooks/use-permission";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { PERMISSIONS } from "@/lib/permissions";
import { phoneShelf, type ShelfFilter } from "@/lib/products/phone-shelf";
import type { Product } from "@/types/product";
import { ShelfOutline } from "./products-outline";
import { ShelfList } from "./shelf-list";
import { SHELF, ShelfEmpty, ShelfTop } from "./shelf-parts";

/**
 * The phone app's Products tab: one list to check a price or fix a count while
 * standing at the shelf. Photo, name, price and stock on each row; a tap on
 * the stock opens the same count window the computer uses. Categories, bulk
 * edits, exports and the other tabs stay on the computer's page, one tap away.
 */
export function PhoneProductsPage() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const queryClient = useQueryClient();
    const failureHint = useLoadFailureHint();
    const { products, pending, error, refetch } = useProductsCrud();
    const { can, role } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    const [query, setQuery] = useState("");
    useLinkedProductSearch(useSearchParams(), setQuery);
    const [filter, setFilter] = useState<ShelfFilter>("all");
    const [adjusting, setAdjusting] = useState<Product | null>(null);
    const opening = useOpening(pending);
    const { counts, shown, extra } = useMemo(() => phoneShelf(products, { query, filter }), [products, query, filter]);

    const list = () => {
        if (pending) return <ShelfOutline />;
        if (error && products.length === 0) {
            const failure = failureHint(error);
            return (
                <PhoneEmpty
                    alert
                    name="failed"
                    icon={failure.kind === "network" ? WifiOff : CloudAlert}
                    title={t("phone.products.loadFailed")}
                    text={failure.hint}
                    action={{ label: t("phone.home.retry"), onClick: refetch }}
                />
            );
        }
        if (shown.length > 0 || extra.length > 0) return <ShelfList products={shown} extra={extra} onFixStock={canEdit ? setAdjusting : undefined} />;
        if (counts.all === 0 && query.trim() === "") return <ShelfEmpty onAdd={canEdit ? () => router.push("/products/new") : undefined} />;
        return (
            <PhoneEmpty
                name="noResults"
                icon={SearchX}
                title={t("products.emptyState.title")}
                action={{ label: t("phone.orders.dropAll"), onClick: () => { setQuery(""); setFilter("all"); } }}
            />
        );
    };

    return (
        <div data-testid="phone-products" dir={dir} className={SHELF.page}>
            {/* Until the role is known the top stands as it does for someone who may edit, which most are. */}
            <ShelfTop
                opening={opening}
                mayEdit={canEdit || role === null}
                query={query}
                onQuery={setQuery}
                filter={filter}
                onFilter={setFilter}
                counts={pending ? null : counts}
            />
            <PhonePullRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: ["products"] })}>{list()}</PhonePullRefresh>

            {adjusting && (
                <div className="fixed inset-0 z-[60] flex items-end bg-black/45" onClick={() => setAdjusting(null)}>
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={adjusting.name}
                        className="w-full rounded-t-[28px] bg-[var(--card-bg)] p-4 pb-[max(1rem,var(--safe-area-bottom))]"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <StockQuickAdjust
                            productId={adjusting.id}
                            productName={adjusting.name}
                            currentStock={adjusting.stock_quantity}
                            reserved={adjusting.reserved_quantity || 0}
                            onClose={() => setAdjusting(null)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
