"use client";

import Link from "next/link";
import { formatCount } from "@/lib/format";
import type { DeskShop } from "@/lib/subscription-desk";
import { planLabel } from "@/types/admin";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { ShopActions } from "./shop-actions";
import { ownerLine, shopFacts, TEXT_TONE } from "./shop-facts";
import { StatePill } from "./state-pill";
import { useShopLink } from "@/components/merchants/shop-window/use-shop-link";

interface Props {
  shops: DeskShop[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

const TH = "px-2 py-2 text-left text-xs font-medium text-foreground/60 whitespace-nowrap";
const TD = "px-2 py-2.5 align-middle";
/** The button column stays in sight while the rest of a wide row slides under it. */
const STAY = "sticky right-0 bg-[var(--card-bg)]";

/** The column names, over the rows and over their loading shapes alike. */
export function SubscriptionSheetHead() {
  const t = useT();
  return (
    <thead className="border-b border-[var(--card-border)]">
      <tr>
        <th className={cn(TH, "w-8")}><span className="sr-only">{t("Select", "تحديد")}</span></th>
        <th className={TH}>{t("Shop", "المتجر")}</th>
        <th className={TH}>{t("State", "الحالة")}</th>
        <th className={TH}>{t("When", "إيمتى")}</th>
        <th className={cn(TH, "text-right")}>{t("Charge", "السحب")}</th>
        <th className={cn(TH, "text-right")}>{t("Wallet", "المحفظة")}</th>
        <th className={cn(TH, "text-right")}>{t("Orders 30d", "طلبات 30 يوم")}</th>
        <th className={TH}>{t("Owner / last call", "المسؤول / آخر اتصال")}</th>
        <th className={cn(TH, STAY)}><span className="sr-only">{t("Message", "رسالة")}</span></th>
      </tr>
    </thead>
  );
}

/** The same shops as rows: one line each, for reading many at once. */
export function SubscriptionSheet({ shops, selected, onToggle }: Props) {
  const t = useT();
  const lang = useConsoleLang();
  const now = new Date();
  const shopLink = useShopLink();
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
      <table className="w-full text-sm">
        <SubscriptionSheetHead />
        <tbody>
          {shops.map((shop) => {
            const facts = shopFacts(shop, now, lang);
            const who = ownerLine(shop, now, lang);
            return (
              <tr key={shop.id} className={cn("border-b border-[var(--card-border)] last:border-0", selected.has(shop.id) && "bg-violet-500/5")}>
                <td className={TD}>
                  <input
                    type="checkbox"
                    checked={selected.has(shop.id)}
                    onChange={() => onToggle(shop.id)}
                    aria-label={t(`Select ${shop.name ?? shop.code}`, `حدّد ${shop.name ?? shop.code}`)}
                    className="h-4 w-4 accent-violet-600"
                  />
                </td>
                <td className={cn(TD, "max-w-[190px]")}>
                  <Link href={`/merchants/${shop.id}`} onClick={shopLink(shop.id)} className="name-dir block font-semibold text-foreground truncate text-left hover:underline" title={shop.name ?? undefined}>
                    {shop.name ?? t("Unnamed shop", "متجر بلا اسم")}
                  </Link>
                  <p className="text-xs text-foreground/60">#{shop.code} · {planLabel(shop.plan)}</p>
                </td>
                <td className={TD}><StatePill state={shop.state} /></td>
                <td className={cn(TD, "whitespace-nowrap")}>
                  <p className="text-xs text-foreground/60">{facts.clock.label}</p>
                  <p className={cn("font-semibold", TEXT_TONE[facts.clock.tone])}>{facts.clock.value}</p>
                </td>
                <td className={cn(TD, "text-right whitespace-nowrap tabular-nums")}>{facts.charge.value}</td>
                <td className={cn(TD, "text-right whitespace-nowrap")}>
                  <p className="tabular-nums">{formatCount(Math.round(shop.wallet_iqd))}</p>
                  {facts.cover && <p className={cn("text-xs font-semibold", TEXT_TONE[facts.cover.tone])}>{facts.cover.text}{facts.cover.under && ` · ${facts.cover.under}`}</p>}
                </td>
                <td className={cn(TD, "text-right tabular-nums")}>{formatCount(shop.orders_30d)}</td>
                <td className={cn(TD, "max-w-[180px]")}>
                  <p className="text-xs font-semibold text-foreground/80 truncate" title={who.owner}>{who.owner}</p>
                  <p className="text-xs text-foreground/60 truncate" title={who.call}>{who.call}</p>
                </td>
                <td className={cn(TD, STAY)}><ShopActions shop={shop} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
