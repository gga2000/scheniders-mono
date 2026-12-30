"use client";

// The header and footer the t9 looks share: menu lines, the shop's name in
// the middle, the bag. On the home page the bar lies on the opening itself;
// elsewhere it stands on the page. Each look brings its skin, its inks and
// the size of its name.

import { cn } from "../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../types";
import { CartButton, LookFooterFrame, MenuButton, NavRow, SearchButton, useLookHeader } from "../t3/chrome.client";
import { say } from "../t3/shared";
import { ShopName } from "../t6/shop-name";

/** On a category's own page "all" is the only way to sort its shelf: one chip is no choice. */
const NO_LONE_CHIP = "[data-store-root] [data-catalog-rail]:not(:has(>:nth-child(2))){display:none}\n";

export interface WallLook {
  /** The template's id: names the skin's style tag. */
  id: string;
  skin: string;
  /** The bar's ink (and shade) over the opening. */
  onWall: string;
  badge: string;
  name: string;
  links: string;
  footer: string;
  footerName: string;
  footerButton: string;
}

export function WallHeader({ p, look }: { p: LookHeaderProps; look: WallLook }) {
  const h = useLookHeader(p);
  return (
    <header data-look-header={look.id} className={cn("z-40 w-full", h.overHero ? cn("absolute inset-x-0 top-0", look.onWall) : "relative bg-bk-surface text-bk-ink")}>
      <style href={`bk-${look.id}`} precedence="bk-sections">{`${NO_LONE_CHIP}${look.skin}`}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-[100rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-16", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr] lg:-mx-3" linkClassName={look.links} />
        </div>
        <ShopName h={h} className={cn("lg:[--room:29vw]", look.name)} />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName={h.overHero && !h.open ? look.badge : undefined} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function WallFooter({ p, look }: { p: LookFooterProps; look: WallLook }) {
  return (
    <LookFooterFrame
      p={p}
      className={look.footer}
      nameClassName={look.footerName}
      buttonClassName={look.footerButton}
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
