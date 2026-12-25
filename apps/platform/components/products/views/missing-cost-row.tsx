"use client";

import { useMemo, useState } from "react";
import { CircleDollarSign } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import type { Product } from "@/lib/supabase";
import { formatCount } from "@/lib/utils";
import { MissingCostCard } from "./missing-cost-card";

/** One row on a computer screen. */
const FIRST = 4;

/** The products the profit map can't place because their cost is missing, best earners first. */
export function MissingCostRow({ products, onViewDetails }: { products: Product[]; onViewDetails: (product: Product) => void }) {
  const { t } = useLanguage();
  const { can } = usePermission();
  const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
  const [showAll, setShowAll] = useState(false);
  const ordered = useMemo(() => [...products].sort((a, b) => (b.total_revenue ?? 0) - (a.total_revenue ?? 0)), [products]);

  if (ordered.length === 0) return null;
  const rest = ordered.length - FIRST;

  return (
    <section className="space-y-2" data-testid="missing-cost-row">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <CircleDollarSign className="h-4 w-4 shrink-0" aria-hidden />
          <bdi>{t("products.views.heatmap.missingCost", { count: ordered.length })}</bdi>
        </h2>
        {rest > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            aria-expanded={showAll}
            className="text-sm font-medium text-muted transition-colors hover:text-foreground"
          >
            <bdi>{showAll ? t("products.views.heatmap.showLess") : t("products.views.heatmap.showRest", { n: formatCount(rest) })}</bdi>
          </button>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(showAll ? ordered : ordered.slice(0, FIRST)).map((product) => (
          <MissingCostCard
            key={product.id}
            product={product}
            // Sold by the kilo: the cost is per kilo there, so it is typed on its page.
            editable={canEdit && !product.is_archived && !product.sell_unit}
            onViewDetails={onViewDetails}
          />
        ))}
      </div>
    </section>
  );
}
