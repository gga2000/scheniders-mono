import { Link2Off, MessageCircle } from "lucide-react";
import { cn } from "@scheniders/shared";
import { SHOP_WORDS, type ShopLocale } from "@/lib/shop-link/words";
import { DISPLAY, GREEN_BUTTON, TEXT } from "./look";

/** A link that opens nothing: closed, changed for a new one, or mistyped. It never says which. */
export function ClosedLink({ store, locale, href }: { store: string; locale: ShopLocale; href: string | null }) {
  const words = SHOP_WORDS[locale];
  return (
    <main className={cn("grid min-h-dvh content-center justify-items-center gap-4 bg-[#1d1715] px-6 py-16 text-center text-white", TEXT)}>
      <Link2Off className="size-14 text-[#ffd29a]" aria-hidden="true" />
      <p className="text-[16px] font-semibold text-[#cfc6bc] [unicode-bidi:plaintext]">{store}</p>
      <h1 className={cn("text-[36px] font-bold leading-[1.15]", DISPLAY)}>{words.closed}</h1>
      <p className="max-w-[30ch] text-[17px] font-medium leading-relaxed text-[#e7decf]">{words.closedWhat}</p>
      {href && <a href={href} target="_blank" rel="noreferrer" className={cn(GREEN_BUTTON, "mt-3 min-h-14 px-7 text-[16px]")}><MessageCircle className="size-5" aria-hidden="true" />{words.message}</a>}
    </main>
  );
}
