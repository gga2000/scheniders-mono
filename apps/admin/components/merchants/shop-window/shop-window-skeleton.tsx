import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { getMerchantCode } from "@scheniders/shared";
import { DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { useT } from "@/lib/console-lang";
import type { DeskAnswer } from "@/lib/subscription-desk";
import type { AdminTenant } from "@/types/admin";
import { cn } from "@/lib/utils";
import { SW_CARD } from "./ui";

interface ListedShop {
  name: string;
  code: string | null;
}

/** The shop's name and number from the list behind the window, already read; null when no list holds it. */
export function shopInLists(queryClient: QueryClient, shopId: string): ListedShop | null {
  for (const [, page] of queryClient.getQueriesData<DeskAnswer>({ queryKey: ["admin", "merchants", "subscriptions"] })) {
    const shop = page?.shops.find((row) => row.id === shopId);
    if (shop) return { name: shop.name ?? "", code: shop.code };
  }
  type Pages = InfiniteData<{ merchants: AdminTenant[] }>;
  for (const [, list] of queryClient.getQueriesData<Pages>({ queryKey: ["admin", "merchants", "infinite"] })) {
    const shop = list?.pages.flatMap((page) => page.merchants).find((row) => row.id === shopId);
    if (shop) return { name: shop.business_name, code: getMerchantCode(shop) };
  }
  return null;
}

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-foreground/[0.07] motion-reduce:animate-none", className)} />;
}

/** The window while a shop loads: its name at once, and grey shapes where its parts land, so nothing jumps. */
export function ShopWindowSkeleton({ shop, onClose }: { shop: ListedShop | null; onClose: () => void }) {
  const t = useT();
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" aria-busy="true" data-testid="shop-window-loading">
      <div className="flex items-center gap-3 px-6 py-4">
        <Bar className="h-12 w-12 shrink-0 rounded-2xl" />
        <div className="min-w-0">
          <DialogTitle className="truncate text-[21px] font-extrabold leading-tight text-foreground" title={shop?.name}>
            <bdi>{shop?.name || t("Opening the shop", "دا نفتح المتجر…")}</bdi>
          </DialogTitle>
          <div className="mt-1 flex h-6 items-center gap-2">
            {shop?.code && <span className="font-mono text-[13px] font-semibold tabular-nums text-foreground/70">#{shop.code}</span>}
            <Bar className="h-5 w-24 rounded-full" />
          </div>
        </div>
        <DialogDescription className="sr-only">{t("One shop, over the Merchants list.", "متجر واحد، فوق قائمة التجار.")}</DialogDescription>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close", "سدّ")}
          title={t("Close", "سدّ")}
          className="ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--background)] text-foreground hover:bg-foreground/10"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex h-[66px] shrink-0 items-center gap-4 border-y border-[var(--card-border)] px-6">
        <Bar className="h-10 w-10 rounded-xl" />
        <Bar className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid min-h-0 flex-1 content-start gap-[18px] bg-[#F7F4EF] px-6 py-3.5 dark:bg-[#131211] min-[1140px]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="col-span-full grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <Bar key={n} className="h-[104px] rounded-[18px]" />
          ))}
        </div>
        <div className="grid content-start gap-3 md:grid-cols-2">
          <Bar className="col-span-full h-10 w-3/4 rounded-[14px]" />
          {[0, 1].map((n) => (
            <div key={n} className={cn(SW_CARD, "h-[190px] space-y-4 px-[18px] py-4")}>
              <Bar className="h-5 w-28" />
              <Bar className="h-8 w-36" />
              <Bar className="h-3.5 w-full" />
            </div>
          ))}
        </div>
        <div className={cn(SW_CARD, "h-[190px] space-y-4 px-[18px] py-4")}>
          <Bar className="h-5 w-28" />
          <Bar className="h-5 w-40" />
          <Bar className="h-8 w-full" />
        </div>
      </div>
    </div>
  );
}
