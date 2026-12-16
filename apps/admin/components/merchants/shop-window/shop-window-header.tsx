"use client";

import { ChevronLeft, ChevronRight, ExternalLink, Maximize2, Minimize2, X } from "lucide-react";
import { getMerchantCode } from "@scheniders/shared";
import { storeAddress } from "@scheniders/shared/store-address";
import { DialogTitle } from "@scheniders/ui/dialog";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import { CopyableText } from "@/components/shared/copyable-text";
import { SupportViewButton } from "@/components/support/support-view-button";
import { StatePill } from "@/components/merchants/subscriptions/state-pill";
import { TONE_DOT } from "@/components/merchants/detail/shop-status";
import type { ShopStatusLine } from "@/lib/shop-status";
import type { SubscriptionState } from "@/lib/subscription-desk";
import { inkOn } from "@/lib/ink-on";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import { planLabel } from "@/types/admin";
import { SW_BTN, SW_ICON_BTN } from "./ui";
import { ShopTriesChip } from "./shop-tries-chip";

export interface Pager {
  at: number;
  of: number;
  previous: string | null;
  next: string | null;
}

interface ShopWindowHeaderProps {
  tenant: MerchantDetail["tenant"];
  line: ShopStatusLine;
  state: SubscriptionState | null;
  pager: Pager | null;
  /** A write on this shop runs, or a form is open: the pager waits, so no form lands on the next shop. */
  pagerWaits: boolean;
  onGo: (shopId: string) => void;
  canViewAsMerchant: boolean;
  full: boolean;
  onToggleFull: () => void;
  onClose: () => void;
}

/** Who the shop is, where it stands, the place in the list, and the window's own buttons. */
export function ShopWindowHeader({
  tenant,
  line,
  state,
  pager,
  pagerWaits,
  onGo,
  canViewAsMerchant,
  full,
  onToggleFull,
  onClose,
}: ShopWindowHeaderProps) {
  const colour = tenant.branding?.primary_color || "#1E1E1E";
  const code = `#${getMerchantCode(tenant)}`;
  const t = useT();
  // The plan names stay as the product writes them; only the internal plan's aside is in the page's language, as on the list.
  const plan = tenant.plan === "internal" ? t(planLabel(tenant.plan), "Internal (بلا رسوم)") : planLabel(tenant.plan);
  return (
    <header className="flex items-center gap-3 px-6 py-4">
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-bold"
        style={{ backgroundColor: colour, color: inkOn(colour) }}
        aria-hidden
      >
        {tenant.business_name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0">
        <DialogTitle className="truncate text-[21px] font-extrabold leading-tight text-foreground" title={tenant.business_name}>
          <bdi>{tenant.business_name}</bdi>
        </DialogTitle>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <CopyableText value={code} display={code} className="font-mono text-[13px] font-semibold tabular-nums text-foreground/70" />
          <span className="rounded-full border border-[var(--card-border)] px-2.5 py-0.5 text-[13px] font-semibold text-foreground">
            {plan}
          </span>
          <ShopTriesChip tenantId={tenant.id} />
          {state ? (
            <StatePill state={state} />
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-2.5 py-0.5 text-[13px] font-semibold text-foreground">
              <span aria-hidden className={cn("h-2 w-2 rounded-full", TONE_DOT[line.tone])} />
              {line.label}
            </span>
          )}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {pager && pager.of > 1 && (
          <div className="flex items-center gap-1 rounded-[14px] bg-foreground/[0.05] p-1" data-testid="shop-window-pager">
            <button
              type="button"
              aria-label={t("Previous shop", "المتجر اللي قبله")}
              title={t("Previous shop", "المتجر اللي قبله")}
              disabled={!pager.previous || pagerWaits}
              onClick={() => pager.previous && onGo(pager.previous)}
              className={SW_ICON_BTN}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <span className="px-2 text-[13px] font-semibold tabular-nums text-foreground">
              {pager.at + 1} {t("of", "من")} {pager.of}
            </span>
            <button
              type="button"
              aria-label={t("Next shop", "المتجر اللي بعده")}
              title={t("Next shop", "المتجر اللي بعده")}
              disabled={!pager.next || pagerWaits}
              onClick={() => pager.next && onGo(pager.next)}
              className={SW_ICON_BTN}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        <span aria-hidden className="mx-1 h-6 w-px bg-[var(--card-border)]" />
        {canViewAsMerchant && <SupportViewButton tenantId={tenant.id} />}
        <a href={`https://${storeAddress(tenant.slug)}`} target="_blank" rel="noopener noreferrer" className={SW_BTN}>
          <ExternalLink className="h-4 w-4" aria-hidden />
          {t("Open store", "افتح المتجر")}
        </a>
        <button
          type="button"
          onClick={onToggleFull}
          aria-label={full ? t("Back to window size", "رجّع لحجم النافذة") : t("Full screen", "ملء الشاشة")}
          title={full ? t("Back to window size", "رجّع لحجم النافذة") : t("Full screen", "ملء الشاشة")}
          aria-pressed={full}
          className={SW_ICON_BTN}
        >
          {full ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close", "سدّ")}
          title={t("Close", "سدّ")}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--background)] text-foreground transition-colors hover:bg-foreground/10"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </header>
  );
}
