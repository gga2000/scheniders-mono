"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { formatIQD } from "@/lib/utils";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Zap, Plus, Trash2, Search, Package, Check, Gift, ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { Product } from "@/lib/supabase";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useLanguage } from "@/hooks/use-language";

export interface OrderBumpFormData {
    bump_product_id: string;
    discount_percentage: number;
    /** A fixed price set on the Offers page (null = the percentage). This
     *  section shows it and never writes it: the price and its below-cost
     *  check are the Offers page's. */
    fixed_price?: number | null;
    headline: string;
    description: string;
    display_order: number;
    is_active: boolean;
    // For UI display
    bump_product_name?: string;
    bump_product_price?: number;
    bump_product_image?: string;
}

interface OrderBumpsSectionProps {
    bumps: OrderBumpFormData[];
    onChange: (bumps: OrderBumpFormData[]) => void;
    currentProductId?: string;
}

export function OrderBumpsSection({ bumps, onChange, currentProductId }: OrderBumpsSectionProps) {
    const { t } = useLanguage();
    const { products } = useProductsCrud();
    const [showSearch, setShowSearch] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");

    const addedIds = new Set(bumps.map((b) => b.bump_product_id));

    const availableProducts = useMemo(() => {
        return products
            .filter(
                (p) =>
                    p.id !== currentProductId &&
                    !addedIds.has(p.id) &&
                    !p.is_archived
            )
            .filter(
                (p) =>
                    !searchQuery ||
                    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    (p.sku && p.sku.toLowerCase().includes(searchQuery.toLowerCase()))
            );
    }, [products, currentProductId, addedIds, searchQuery]);

    const addBump = (product: Product) => {
        const newBumps: OrderBumpFormData[] = [
            ...bumps,
            {
                bump_product_id: product.id,
                discount_percentage: 10,
                headline: t("products.ed.bump.defaultHeadline", { name: product.name }),
                description: t("products.ed.bump.defaultDescription"),
                display_order: bumps.length,
                is_active: true,
                bump_product_name: product.name,
                bump_product_price: product.price,
                bump_product_image: product.image_url,
            },
        ];
        onChange(newBumps);
        setSearchQuery("");
        setShowSearch(false);
    };

    const removeBump = (index: number) => {
        const newBumps = bumps.filter((_, i) => i !== index);
        onChange(newBumps);
    };

    const updateBump = (index: number, updates: Partial<OrderBumpFormData>) => {
        const newBumps = bumps.map((bump, i) =>
            i === index ? { ...bump, ...updates } : bump
        );
        onChange(newBumps);
    };

    const getDiscountedPrice = (price: number, discount: number) => {
        return price * (1 - discount / 100);
    };

    return (
        <div className="space-y-5">
            {/* Offers live on their own page now; this list keeps working. */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] px-3 py-2" data-testid="bumps-offers-link">
                <span className="flex items-center gap-2 text-sm text-foreground" dir="auto">
                    <Gift className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    {t("offers.links.title")}
                </span>
                <Link href="/offers" className="inline-flex items-center gap-1 text-sm font-semibold text-foreground underline underline-offset-4">
                    {t("offers.links.open")}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
            </div>

            {/* Header */}
            <div className="flex items-center justify-end">
                <button
                    type="button"
                    onClick={() => setShowSearch(!showSearch)}
                    className="h-9 px-4 flex items-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-sm font-medium text-foreground hover:border-[var(--foreground-muted)] transition-colors disabled:opacity-50"
                >
                    <Plus className="w-4 h-4" />
                    {t("products.ed.bump.add")}
                </button>
            </div>

            {/* Search dropdown */}
            <AnimatePresence>
                {showSearch && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="border border-[var(--card-border)] rounded-xl overflow-hidden"
                    >
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={t("products.ed.bump.search")}
                                autoFocus
                                className="w-full pl-10 pr-4 py-3 bg-[var(--background)] text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none"
                            />
                        </div>
                        <div className="max-h-48 overflow-y-auto border-t border-[var(--card-border)]">
                            {availableProducts.length === 0 ? (
                                <p className="p-4 text-sm text-muted text-center">{t("products.noProducts")}</p>
                            ) : (
                                availableProducts.slice(0, 10).map((product) => (
                                    <button
                                        key={product.id}
                                        type="button"
                                        onClick={() => addBump(product)}
                                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--background)] transition-colors text-left"
                                    >
                                        {product.image_url ? (
                                            <ThumbImg
                                                size={32}
                                                src={product.image_url}
                                                alt=""
                                                className="w-8 h-8 rounded-lg object-cover"
                                            />
                                        ) : (
                                            <div className="w-8 h-8 rounded-lg bg-[var(--card-border)] flex items-center justify-center">
                                                <Package className="w-4 h-4 text-muted" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium text-foreground truncate">{product.name}</p>
                                            {product.sku && <p className="text-xs text-muted">{product.sku}</p>}
                                        </div>
                                        <span className="text-sm text-muted">{formatIQD(product.price ?? 0)}</span>
                                    </button>
                                ))
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Empty state */}
            {bumps.length === 0 && !showSearch && (
                <div className="p-8 bg-[var(--background)] rounded-xl border border-dashed border-[var(--card-border)] text-center">
                    <Zap className="w-8 h-8 text-muted mx-auto mb-2" />
                    <p className="text-muted text-sm">
                        {t("products.ed.bump.empty")}
                    </p>
                </div>
            )}

            {/* Bump cards */}
            <AnimatePresence>
                {bumps.map((saved, index) => {
                    const live = products.find((p) => p.id === saved.bump_product_id);
                    const bump = {
                        ...saved,
                        bump_product_name: saved.bump_product_name || live?.name,
                        bump_product_price: saved.bump_product_price ?? live?.price,
                        bump_product_image: saved.bump_product_image || live?.image_url || undefined,
                    };
                    const originalPrice = bump.bump_product_price || 0;
                    const fixed = bump.fixed_price != null && bump.fixed_price > 0 ? bump.fixed_price : null;
                    const discountedPrice = fixed ?? getDiscountedPrice(originalPrice, bump.discount_percentage);

                    return (
                        <motion.div
                            key={bump.bump_product_id}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -12 }}
                            className={`p-4 bg-[var(--background)] rounded-xl border border-[var(--card-border)] space-y-3 ${
                                !bump.is_active ? "opacity-60" : ""
                            }`}
                        >
                            {/* Top row */}
                            <div className="flex items-center gap-3">
                                {/* Toggle */}
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={bump.is_active}
                                    aria-label={bump.bump_product_name || t("products.ed.related.unknown")}
                                    disabled={fixed !== null}
                                    title={fixed !== null ? t("offers.links.fixedHint") : undefined}
                                    onClick={() => updateBump(index, { is_active: !bump.is_active })}
                                    className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                                        bump.is_active ? "bg-emerald-500" : "bg-gray-300"
                                    }`}
                                >
                                    <span
                                        className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform shadow-sm ${
                                            bump.is_active ? "translate-x-4" : "translate-x-0"
                                        }`}
                                    />
                                </button>

                                {/* Product image */}
                                {bump.bump_product_image ? (
                                    <ThumbImg
                                        size={40}
                                        src={bump.bump_product_image}
                                        alt=""
                                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                                    />
                                ) : (
                                    <div className="w-10 h-10 rounded-lg bg-[var(--card-border)] flex items-center justify-center shrink-0">
                                        <Package className="w-5 h-5 text-muted" />
                                    </div>
                                )}

                                {/* Product name */}
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate">
                                        {bump.bump_product_name || t("products.ed.related.unknown")}
                                    </p>
                                </div>

                                {/* Prices */}
                                <div className="flex items-center gap-2 shrink-0">
                                    {fixed !== null || bump.discount_percentage > 0 ? (
                                        <>
                                            <span className="text-sm text-muted line-through">
                                                {formatIQD(originalPrice)}
                                            </span>
                                            <span className="text-sm font-medium text-emerald-600 dark:text-emerald-300">
                                                {formatIQD(Math.round(discountedPrice))}
                                            </span>
                                        </>
                                    ) : (
                                        <span className="text-sm font-medium text-foreground">
                                            {formatIQD(originalPrice)}
                                        </span>
                                    )}
                                </div>

                                {/* Delete */}
                                <button
                                    type="button"
                                    onClick={() => removeBump(index)}
                                    aria-label={t("common.delete")}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors shrink-0 dark:hover:bg-rose-500/15"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Middle: text inputs */}
                            <div className="space-y-2">
                                <input
                                    type="text"
                                    value={bump.headline}
                                    onChange={(e) => updateBump(index, { headline: e.target.value })}
                                    placeholder={t("products.ed.bump.headline")}
                                    className="w-full px-3 py-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg text-sm text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
                                />
                                <textarea
                                    value={bump.description}
                                    onChange={(e) => updateBump(index, { description: e.target.value })}
                                    placeholder={t("products.ed.bump.description")}
                                    rows={2}
                                    className="w-full px-3 py-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg text-sm text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] resize-none"
                                />
                            </div>

                            {/* Bottom row: discount, or the fixed price the Offers page set */}
                            {fixed !== null ? (
                                <p className="flex flex-wrap items-center gap-2 text-sm text-foreground" dir="auto" data-testid="bump-fixed-price">
                                    {t("offers.links.fixed", { price: formatIQD(fixed) })}
                                    <Link href="/offers" className="font-semibold underline underline-offset-4">
                                        {t("offers.links.open")}
                                    </Link>
                                </p>
                            ) : (
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        aria-label={t("products.ed.bump.percent")}
                                        value={bump.discount_percentage}
                                        onChange={(e) =>
                                            updateBump(index, {
                                                discount_percentage: Math.min(100, Math.max(0, parseInt(e.target.value) || 0)),
                                            })
                                        }
                                        min={0}
                                        max={100}
                                        className="w-20 px-3 py-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg text-sm text-center text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
                                    />
                                    <span className="text-sm text-muted">%</span>
                                </div>
                                {bump.discount_percentage > 0 && (
                                    <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-md text-xs font-medium dark:bg-emerald-500/15 dark:text-emerald-300">
                                        {formatIQD(Math.round(discountedPrice))}
                                    </span>
                                )}
                            </div>
                            )}

                            {/* Preview card */}
                            <div className="space-y-1">
                                <p className="text-xs text-muted">{t("products.bump.customerSees")}</p>
                                <div className="p-3 bg-[var(--pastel-yellow)] rounded-lg border border-yellow-200 dark:border-yellow-500/30">
                                    <div className="flex items-start gap-2">
                                        <div className="w-4 h-4 mt-0.5 border-2 border-yellow-600 rounded shrink-0 flex items-center justify-center">
                                            {/* Unchecked checkbox - visual only */}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-yellow-900 dark:text-yellow-300">
                                                {bump.headline || t("products.bump.sampleTitle")}
                                            </p>
                                            <p className="text-xs text-yellow-800 mt-0.5 dark:text-yellow-300">
                                                {bump.description || t("products.bump.sampleBody")}
                                            </p>
                                            <div className="flex items-center gap-2 mt-1">
                                                {fixed !== null || bump.discount_percentage > 0 ? (
                                                    <>
                                                        <span className="text-xs text-yellow-700 line-through dark:text-yellow-300">
                                                            {formatIQD(originalPrice)}
                                                        </span>
                                                        <span className="text-sm font-bold text-yellow-900 dark:text-yellow-300">
                                                            {formatIQD(Math.round(discountedPrice))}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <span className="text-sm font-bold text-yellow-900 dark:text-yellow-300">
                                                        {formatIQD(originalPrice)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
}
