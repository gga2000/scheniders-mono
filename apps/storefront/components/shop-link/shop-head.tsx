import { MessageCircle } from "lucide-react";
import { cn } from "@scheniders/shared";
import { DISPLAY } from "./look";
import { useShop } from "./shop-context";

/** Whose goods these are, and whose page it is. */
export function ShopHead({ store }: { store: string }) {
  const { page, words, chat } = useShop();
  const href = chat(words.sayHello(page.shop.name));
  return (
    <header className="bg-[#1d1715] text-white">
      <div className={cn("mx-auto flex min-h-[72px] max-w-[560px] items-center gap-3 py-2.5 pl-4 pr-2.5", DISPLAY)}>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="truncate text-left text-[15px] font-semibold leading-tight text-[#cfc6bc] [unicode-bidi:plaintext]">{store}</p>
          <h1 className="truncate text-left text-[24px] font-bold leading-[1.15] [unicode-bidi:plaintext]">{page.shop.name}</h1>
        </div>
        {href && (
          <a href={href} target="_blank" rel="noreferrer" aria-label={words.message} className="grid size-12 shrink-0 place-items-center rounded-full bg-white/[0.12] active:bg-white/20">
            <MessageCircle className="size-[22px]" aria-hidden="true" />
          </a>
        )}
      </div>
    </header>
  );
}
