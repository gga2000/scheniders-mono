"use client";

import { useState, type FormEvent } from "react";
import { Check, Loader2, Package } from "lucide-react";
import { ProductThumb } from "@/components/products/product-thumb";
import { useLanguage } from "@/hooks/use-language";
import { useUpdateProductMutation } from "@/hooks/use-products-query";
import { toast } from "@/hooks/use-toast";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { productMargin } from "@/lib/products/sort-products";
import type { Product } from "@/lib/supabase";
import { formatIQD, parseWholeNumber } from "@/lib/utils";

interface MissingCostCardProps {
  product: Product;
  /** False opens the product's page instead of taking the cost here. */
  editable: boolean;
  onViewDetails: (product: Product) => void;
}

/** A product with no cost: type it here and it joins the profit map. */
export function MissingCostCard({ product, editable, onViewDetails }: MissingCostCardProps) {
  const { t } = useLanguage();
  const update = useUpdateProductMutation();
  const [text, setText] = useState("");
  const parsed = parseWholeNumber(text);
  const cost = parsed !== null && parsed > 0 ? parsed : null;
  const margin = cost === null ? null : productMargin({ price: product.price, cost });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (cost === null || update.isPending) return;
    try {
      await update.mutateAsync({ id: product.id, data: { cost }, expectedUpdatedAt: product.updated_at });
    } catch (err) {
      toast.error(t(productWriteErrorKey(err)));
      return;
    }
    toast.success(t("products.views.heatmap.costSaved", { name: product.name }));
  };

  return (
    <form
      onSubmit={save}
      className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-2.5"
      data-testid={`missing-cost-${product.id}`}
    >
      <button
        type="button"
        onClick={() => onViewDetails(product)}
        aria-label={product.name}
        className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--background)]"
      >
        {product.image_url ? (
          <ProductThumb src={product.image_url} alt="" sizes="48px" />
        ) : (
          <Package className="h-5 w-5 text-muted" aria-hidden />
        )}
      </button>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <p dir="auto" className="min-w-0 truncate text-left text-xs font-semibold text-foreground">
            {product.name}
          </p>
          <span className="shrink-0 text-[11px] tabular-nums text-muted">{formatIQD(product.price)}</span>
        </div>
        {editable ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              dir="auto"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("products.views.heatmap.costPlaceholder")}
              aria-label={t("products.views.heatmap.costFor", { name: product.name })}
              className="h-8 w-full min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-2 text-left text-sm font-semibold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
            />
            {margin !== null && (
              <bdi dir="ltr" className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                {margin < 0 ? "−" : ""}
                {Math.abs(Math.round(margin))}%
              </bdi>
            )}
            <button
              type="submit"
              disabled={cost === null || update.isPending}
              aria-label={t("common.save")}
              title={t("common.save")}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--ink)] text-white transition-opacity disabled:opacity-30"
            >
              {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onViewDetails(product)}
            className="text-xs font-medium text-foreground underline underline-offset-2"
          >
            {t("products.views.heatmap.costOnPage")}
          </button>
        )}
      </div>
    </form>
  );
}
