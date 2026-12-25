import { ImageIcon, Link2, Package, ShoppingBag, Truck, type LucideIcon } from "lucide-react";
import type { SetupStepKey } from "@/lib/shop-setup";

/** Each step's icon and its two names: what we do on the call, and the one thing the shop then has. */
export const STEP_WORDS: Record<SetupStepKey, { icon: LucideIcon; en: string; ar: string; thing: { en: string; ar: string } }> = {
  products: { icon: Package, en: "Add the products", ar: "نضيف المنتجات", thing: { en: "Products", ar: "المنتجات" } },
  logo: { icon: ImageIcon, en: "Add the logo", ar: "نحط الشعار", thing: { en: "Logo", ar: "الشعار" } },
  delivery: { icon: Truck, en: "Set the delivery prices", ar: "نحدد أسعار التوصيل", thing: { en: "Delivery prices", ar: "أسعار التوصيل" } },
  test_order: { icon: ShoppingBag, en: "Make a test order", ar: "نسوي طلب تجربة", thing: { en: "First order", ar: "أول طلب" } },
  store_link: { icon: Link2, en: "Send the store link", ar: "ندز رابط المتجر", thing: { en: "Store link", ar: "رابط المتجر" } },
};
