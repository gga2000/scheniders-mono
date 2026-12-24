"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { z } from "zod";
import { getMerchantCode } from "@scheniders/shared";
import { adminFetch } from "@/lib/admin-fetch";
import { useT } from "@/lib/console-lang";
import { useShopWindow } from "@/store/use-shop-window";
import { SHOP_PARAM, shopCodeFrom } from "./shop-link";

const listSchema = z.object({
  merchants: z.array(z.object({ id: z.string().uuid(), display_id: z.union([z.number(), z.string()]).nullable().optional() })),
});

/**
 * Opens the shop window a copied link names (/merchants?shop=100184), then
 * takes the number out of the address, so closing the window and reloading
 * leave the list as it is. The shop is found by its number with the list's
 * own search; a number that names no shop says so.
 */
export function OpenShopFromAddress() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const open = useShopWindow((s) => s.openAlone);
  const t = useT();
  const code = shopCodeFrom(params.get(SHOP_PARAM));
  const done = useRef<string | null>(null);

  useEffect(() => {
    if (!code || done.current === code) return;
    done.current = code;
    const rest = new URLSearchParams(Array.from(params.entries()));
    rest.delete(SHOP_PARAM);
    const clean = rest.toString() ? `${pathname}?${rest.toString()}` : pathname;
    void (async () => {
      const res = await adminFetch(`/api/merchants?search=${encodeURIComponent(code)}&limit=20&page=1`).catch(() => null);
      const list = res?.ok ? listSchema.safeParse(await res.json().catch(() => null)) : null;
      const shop = list?.success ? list.data.merchants.find((row) => getMerchantCode(row) === code.padStart(6, "0")) : undefined;
      if (shop) open(shop.id);
      else if (list?.success) toast.error(t(`No shop has the number #${code}.`, `ماكو متجر رقمه #${code}.`));
      else toast.error(t(`Could not open shop #${code}. Search for it in the list.`, `ما كدرنا نفتح المتجر #${code}. دوّره بالقائمة.`));
      router.replace(clean, { scroll: false });
    })();
  }, [code, open, params, pathname, router, t]);

  return null;
}
