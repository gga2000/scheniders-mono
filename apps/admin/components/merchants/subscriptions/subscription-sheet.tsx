"use client";

import Link from "next/link";
import { formatCount } from "@/lib/format";
import type { DeskShop } from "@/lib/subscription-desk";
import { planLabel } from "@/types/admin";
import { cn } from "@/lib/utils";
import { ShopActions } from "./shop-actions";
import { ownerLine, shopFacts, TEXT_TONE } from "./shop-facts";
import { StatePill } from "./state-pill";
import { useShopLink } from "@/components/merchants/shop-window/use-shop-link";

interface Props {
  shops: DeskShop[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

const TH = "px-3 py-2 text-left text-xs font-medium text-foreground/60 whitespace-nowrap";
const TD = "px-3 py-2.5 align-middle";

/** The same shops as rows: one line each, for reading many at once. */
export function SubscriptionSheet({ shops, selected, onToggle }: Props) {
  const shopLink = useShopLink();
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
      <table className="w-full text-sm">
        <thead className="border-b border-[var(--card-border)]">
          <tr>
            <th className={cn(TH, "w-8")}><span className="sr-only">Select</span></th>
            <th className={TH}>Shop</th>
            <th className={TH}>State</th>
            <th className={TH}>When</th>
            <th className={cn(TH, "text-right")}>Charge</th>
            <th className={cn(TH, "text-right")}>Wallet</th>
            <th className={cn(TH, "text-right")}>Orders 30d</th>
            <th className={TH}>Owner / last call</th>
            <th className={TH}><span className="sr-only">Message</span></th>
          </tr>
        </thead>
        <tbody>
          {shops.map((shop) => {
            const facts = shopFacts(shop);
            const who = ownerLine(shop);
            return (
              <tr key={shop.id} className={cn("border-b border-[var(--card-border)] last:border-0", selected.has(shop.id) && "bg-violet-500/5")}>
                <td className={TD}>
                  <input
                    type="checkbox"
                    checked={selected.has(shop.id)}
                    onChange={() => onToggle(shop.id)}
                    aria-label={`Select ${shop.name ?? shop.code}`}
                    className="h-4 w-4 accent-violet-600"
                  />
                </td>
                <td className={cn(TD, "max-w-[220px]")}>
                  <Link href={`/merchants/${shop.id}`} onClick={shopLink(shop.id)} dir="auto" className="block font-semibold text-foreground truncate text-left hover:underline" title={shop.name ?? undefined}>
                    {shop.name ?? "Unnamed shop"}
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
                  {facts.cover && <p className={cn("text-xs font-semibold", TEXT_TONE[facts.cover.tone])}>{facts.cover.text}</p>}
                </td>
                <td className={cn(TD, "text-right tabular-nums")}>{formatCount(shop.orders_30d)}</td>
                <td className={cn(TD, "max-w-[180px]")}>
                  <p className="text-xs font-semibold text-foreground/80 truncate" title={who.owner}>{who.owner}</p>
                  <p className="text-xs text-foreground/60 truncate" title={who.call}>{who.call}</p>
                </td>
                <td className={TD}><ShopActions shop={shop} compact /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
