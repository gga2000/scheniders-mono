"use client";

// Takka's header and footer. On the home page the bar lies on the lit wall
// and takes the colour of the cover the phone has on (see ./tones).

import { cn } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../../t3/chrome.client";
import { say } from "../say";
import { findingCss } from "../../t6/finding";
import { ShopName } from "../../t6/shop-name";
import { skinOf } from "../skin";
import { ASK_CSS } from "./tones";

const SKIN = `${skinOf("cover_spin", "999px", 800)}${findingCss({ photo: "4/5.7", corner: "1.6rem", weight: 800, box: "1.6rem" })}${ASK_CSS}`;

export function TakkaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header
      data-look-header="takka"
      className={cn("z-40 w-full", h.isHome ? "absolute inset-x-0 top-0 text-[var(--tk-ink,var(--bk-ink))]" : "relative bg-bk-surface text-bk-ink")}
    >
      <style href="bk-t8_takka" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[92rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-12", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName="text-base font-semibold" />
        </div>
        <ShopName h={h} className="text-2xl font-extrabold lg:text-4xl" cut="t8-name text-center" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName={h.isHome ? "bg-[var(--tk-ink,var(--bk-ink))] text-[var(--tk-light,var(--bk-surface))]" : undefined} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function TakkaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-[var(--tk-ink,var(--bk-secondary))] text-[var(--tk-light,var(--bk-on-secondary))]"
      nameClassName="text-6xl font-extrabold leading-[1.2] lg:text-8xl lg:leading-[1.2]"
      buttonClassName="bg-[var(--tk-light,var(--bk-on-secondary))] text-[var(--tk-ink,var(--bk-secondary))]"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp", "لە واتسئاپ بپرسە")}
    />
  );
}
