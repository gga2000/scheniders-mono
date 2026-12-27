"use client";

import Link from "next/link";
import { Store } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { ROW_QUIET } from "./row-buttons";

/** Opens the shop: in the shop window when the page has one, on its own page otherwise. */
export function OpenShopButton({ shopId, onOpenShop }: { shopId: string; onOpenShop?: (id: string) => void }) {
  const t = useT();
  const words = (
    <>
      {/* On a phone the words alone leave room for the time chip and Call on one line. */}
      <Store className="h-4 w-4 max-sm:hidden" aria-hidden="true" />
      {t("Open shop", "افتح المتجر")}
    </>
  );
  if (onOpenShop) {
    return (
      <button type="button" className={ROW_QUIET} onClick={() => onOpenShop(shopId)}>
        {words}
      </button>
    );
  }
  return (
    <Link href={`/merchants/${shopId}`} className={ROW_QUIET}>
      {words}
    </Link>
  );
}
