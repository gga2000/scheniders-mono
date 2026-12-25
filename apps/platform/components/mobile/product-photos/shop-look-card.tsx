"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { FIRST_SHOP_LOOK, shopStyle, type ShopLook } from "@/lib/product-photos/shop-look";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { LookPreview } from "./look-preview";

/** The look of the shop's photos, and the way to choose it. */
export function ShopLookCard({ look, onOpen }: { look: ShopLook | null; onOpen: () => void }) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const shown = look ?? FIRST_SHOP_LOOK;
    return (
        <section data-testid="shop-look-card" className="space-y-4 rounded-[28px] bg-[var(--card-bg)] p-5">
            <div className="flex items-center gap-4">
                <p className="min-w-0 flex-1 space-y-1">
                    <b className={cn(DISPLAY, "block text-2xl leading-tight text-foreground")}>{t("photos.shopLook.title")}</b>
                    <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">{t(look ? "photos.shopLook.chosen" : "photos.shopLook.why")}</span>
                </p>
                <div className="w-44 shrink-0">
                    <LookPreview look={shown} style={shopStyle(tenantId ?? "", shown.turn)} small />
                </div>
            </div>
            <button type="button" onClick={onOpen} className="h-12 w-full rounded-2xl border border-foreground/20 text-base font-bold text-foreground active:bg-foreground/5">
                {t(look ? "photos.shopLook.change" : "photos.shopLook.choose")}
            </button>
        </section>
    );
}
