"use client";

// Shelf's header and footer. The home page has its own large search field;
// everywhere else the field is in the bar, always in sight.

import { MaterialIcon } from "../../../helpers/primitives";
import { useStoreBase } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, Wordmark, useLookHeader } from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";

const SKIN = `${baseSkin("999px")}
[data-store-root] :is(input:not([type=tel]),select,textarea){border-radius:.875rem!important}
[data-store-root] input[type=search]{border-radius:0!important}
`;

export function ShelfHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  const base = useStoreBase();
  const placeholder = say(h.locale, "اكتب اسم المنتج", "Type a product name");
  const field = p.props.show_search && !h.isHome && !h.open;
  return (
    <header className="relative z-40 w-full bg-bk-surface text-bk-ink">
      <style href="bk-t3_shelf" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto flex max-w-[86rem] flex-wrap items-center px-4 lg:h-20 lg:flex-nowrap lg:gap-x-6 lg:px-14", h.rtl && "[direction:rtl]")}>
        <Wordmark h={h} className="min-h-15 text-xl font-bold [direction:ltr] lg:text-2xl" />
        <NavRow h={h} className="[direction:ltr]" linkClassName="text-[0.95rem] font-medium" />
        <div className="-me-2.5 ms-auto flex items-center lg:order-3">
          {p.props.show_search && h.isHome && <SearchButton locale={h.locale} className="hidden lg:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
        {field && (
          <form action={`${base}/search`} method="get" role="search" className="min-w-0 basis-full pb-3 lg:order-2 lg:ms-auto lg:max-w-md lg:flex-1 lg:basis-auto lg:pb-0">
            <label className="flex h-12 items-center gap-2 rounded-full bg-bk-surface-alt px-4 focus-within:outline-2 focus-within:outline-bk-primary">
              <MaterialIcon name="search" className="text-2xl text-bk-primary" />
              <input type="search" name="q" enterKeyHint="search" placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-bk-ink-soft" />
            </label>
          </form>
        )}
      </div>
      {h.drawer}
    </header>
  );
}

export function ShelfFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-3xl font-bold lg:text-4xl"
      buttonClassName="bg-bk-surface text-bk-ink"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
