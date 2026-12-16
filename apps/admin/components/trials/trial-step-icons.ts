import { Banknote, Package, Palette, ShoppingBag, Truck, Wallet, type LucideIcon } from "lucide-react";
import type { TrialStepKey } from "@/lib/trial-tracks";

/** One icon per setup step, the same on the track, the legend and the stuck chip. */
export const STEP_ICON: Record<TrialStepKey, LucideIcon> = {
  first_product: Package,
  store_look: Palette,
  delivery_prices: Banknote,
  first_order: ShoppingBag,
  courier_link: Truck,
  first_money: Wallet,
};
