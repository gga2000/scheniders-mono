import { NotebookText, ShoppingBag, Truck } from "lucide-react";
import { useShop, type ShopTab } from "./shop-context";

const TABS = [["goods", ShoppingBag], ["account", NotebookText], ["lists", Truck]] as const;

/** The three places of a shop's page, under the thumb. */
export function ShopTabs({ tab, onTab }: { tab: ShopTab; onTab: (tab: ShopTab) => void }) {
  const { words } = useShop();
  return (
    <nav className="border-t border-[#e7e5e4] pb-[max(6px,env(safe-area-inset-bottom))]">
      <div className="mx-auto grid max-w-[560px] grid-cols-3 px-2">
        {TABS.map(([key, Icon]) => (
          <button key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => onTab(key)} className="grid min-h-[60px] content-center justify-items-center gap-0.5 text-[13px] font-bold text-[#66605a] aria-[current=page]:text-[#c9252f]">
            <Icon className="size-6" aria-hidden="true" />
            {words.tabs[key]}
          </button>
        ))}
      </div>
    </nav>
  );
}
