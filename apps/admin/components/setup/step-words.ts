import { ImageIcon, Link2, Package, ShoppingBag, Truck, type LucideIcon } from "lucide-react";
import type { SetupStepKey } from "@/lib/shop-setup";

interface Words {
  en: string;
  ar: string;
}

/** Each step's icon, its name on the call's line, and what a shop with or without it is called in the list. */
export const STEP_WORDS: Record<SetupStepKey, Words & { icon: LucideIcon; yes: Words; no: Words }> = {
  products: {
    icon: Package,
    en: "Add the products",
    ar: "نضيف المنتجات",
    yes: { en: "Has products", ar: "عنده منتجات" },
    no: { en: "No products yet", ar: "بعده ما عنده منتجات" },
  },
  logo: {
    icon: ImageIcon,
    en: "Add the logo",
    ar: "نحط الشعار",
    yes: { en: "Has a logo", ar: "عنده شعار" },
    no: { en: "No logo yet", ar: "بعده ما عنده شعار" },
  },
  delivery: {
    icon: Truck,
    en: "Set the delivery prices",
    ar: "نحدد أسعار التوصيل",
    yes: { en: "Has delivery prices", ar: "عنده أسعار توصيل" },
    no: { en: "No delivery prices yet", ar: "بعده ما عنده أسعار توصيل" },
  },
  test_order: {
    icon: ShoppingBag,
    en: "Make a test order",
    ar: "نسوي طلب تجربة",
    yes: { en: "Got an order from its store", ar: "وصله طلب من متجره" },
    no: { en: "No order from its store yet", ar: "بعده ما وصله طلب من متجره" },
  },
  store_link: {
    icon: Link2,
    en: "Send the store link",
    ar: "ندز رابط المتجر",
    yes: { en: "Store link sent", ar: "اندز رابط المتجر" },
    no: { en: "Store link not sent yet", ar: "بعده ما اندز رابط المتجر" },
  },
};
