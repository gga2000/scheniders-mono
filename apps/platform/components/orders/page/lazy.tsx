"use client";

import dynamic from "next/dynamic";

// Heavy orders-page pieces, loaded on the client only. The card list and the
// table are not here: they are the page's content, imported directly (see
// orders-page-list.tsx).
export const OrdersDatePicker = dynamic(
    () => import("@/components/orders/date-picker/orders-date-picker").then(mod => ({ default: mod.OrdersDatePicker })),
    { ssr: false, loading: () => <div className="h-[470px] w-[560px] animate-pulse rounded-[22px] bg-muted/20" /> }
);
export const SavedViewsTabs = dynamic(
    () => import("@/components/orders/saved-views-tabs").then(mod => ({ default: mod.SavedViewsTabs })),
    { ssr: false, loading: () => <div className="w-48 h-10 animate-pulse bg-muted/20 rounded-xl" /> }
);
export const StickyFilterBar = dynamic(
    () => import("@/components/orders/sticky-filter-bar").then(mod => ({ default: mod.StickyFilterBar })),
    { ssr: false, loading: () => <div className="w-full h-14 animate-pulse bg-muted/20 rounded-2xl" /> }
);
export const ScrollToTopButton = dynamic(
    () => import("@scheniders/ui/scroll-to-top-button").then(mod => ({ default: mod.ScrollToTopButton })),
    { ssr: false, loading: () => <div className="hidden" /> }
);
export const BackupPrompt = dynamic(
    () => import("@/components/vault/backup-prompt").then(mod => ({ default: mod.BackupPrompt })),
    { ssr: false, loading: () => <div className="hidden" /> }
);
export const IraqMap = dynamic(
    () => import("@/components/shared/iraq-map").then(mod => ({ default: mod.IraqMap })),
    { ssr: false, loading: () => <div className="w-full h-[350px] animate-pulse bg-muted/20 rounded-2xl" /> }
);
export const AbandonedCartRecoveryStrip = dynamic(
    () => import("@/components/orders/abandoned-cart-recovery-strip").then(mod => ({ default: mod.AbandonedCartRecoveryStrip })),
    { ssr: false, loading: () => null }
);

