"use client";

// The header and footer of the Rihla look. On a perfume's page and on the
// home page the bar lies on the room itself: the shop's name and two round
// buttons, in the room's ink. It belongs to that first screen: it stays while
// the room is pinned and leaves with it. Elsewhere it stands on the page.
// The look also dresses the store's own buy bar as its ink dock.

import { useEffect, useRef, type RefObject } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { useCartBump } from "../../helpers/cart-bump";
import { chromeString } from "../../helpers/chrome-strings";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../types";
import { LookFooterFrame, NavRow, Wordmark, useCartCount, useLookHeader } from "../t3/chrome.client";
import { say } from "../t3/shared";
import { findingCss } from "../t6/finding";
import { BagIcon } from "./icons";

const ID = "t10_rihla";
const SHOP = `[data-store-root]:has([data-look-header=${ID}])`;
const BAR = `${SHOP} [data-sticky-style=soft]`;
// The order form is the store's own: its fields and its receipt stand as
// white cards on the look's paper.
// The bar's old price is a number and its currency in one line of text. Beside
// the perfume's name there is room for the number only, so that line is kept
// one word wide and one line high: the currency falls to a second line that
// is not shown. The price under it carries the currency.
// The bar is drawn for a phone 390 wide; on a narrower one its button and its
// price shrink with the screen, so the two never meet.
/** The arrow of the look's buttons, pointing the way Arabic reads. */
const ARROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M19 12H5M11 6l-6 6 6 6'/%3E%3C/svg%3E")`;

// The rows the store places by itself (what this phone opened lately, other
// perfumes under a perfume) take the look's tall photo and heavy letters.
// The one way to the shop's WhatsApp under the home's questions is the
// look's wide ink button, where the shop wrote no line beside it.
const ASK = `${SHOP} [data-faq-product] [data-action-row=whatsapp]:has(>div:empty)`;

const SKIN = `${findingCss({ photo: "3/4", corner: "1.6rem", weight: 900 })}
${ASK}{margin-top:12px;padding:0;border-radius:22px;background:#1d1715}
${ASK}>div{display:none}
${ASK}>a{flex:1;justify-content:center;gap:10px;min-height:60px;border:0;background:none;color:#fff;font-size:16px;font-weight:800}
${ASK}>a svg{color:inherit}
[data-look-header=${ID}] .rh-ib{position:relative;display:flex;flex:none;align-items:center;justify-content:center;width:42px;height:42px;border-radius:50%;background:rgba(29,23,21,.08)}
[data-look-header=${ID}].absolute .rh-ib{background:rgba(29,23,21,.2)}
${SHOP}:has([data-rh-stage][data-light]) [data-look-header=${ID}].absolute{color:#1d1715}
${SHOP}:has([data-rh-stage][data-light]) [data-look-header=${ID}].absolute .rh-ib{background:rgba(29,23,21,.14)}
${BAR}{left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));margin:0 auto;max-width:366px;border:0;border-radius:30px;background:#1d1715;color:#fff;padding:11px !important;gap:10px;justify-content:space-between;box-shadow:0 16px 34px rgba(10,5,20,.42)}
${BAR}.flex-row-reverse{flex-direction:row}
${BAR}:not(.flex-row-reverse){flex-direction:row-reverse}
${BAR} [data-sticky-primary]{flex:none;min-height:min(62px,15.9vw);padding:0 min(20px,5.13vw);border-radius:21px;box-shadow:none}
${BAR} [data-sticky-primary]>span:first-child{font-size:min(19px,4.87vw);gap:8px}
${BAR} [data-sticky-primary]>span:first-child::after{content:"";flex:none;width:18px;height:18px;background:currentColor;-webkit-mask:${ARROW} center/contain no-repeat;mask:${ARROW} center/contain no-repeat}
${BAR}:not(.flex-row-reverse) [data-sticky-primary]>span:first-child::after{transform:scaleX(-1)}
${BAR} [data-product-price]{flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,auto) auto 1fr;align-items:baseline;justify-items:start;column-gap:6px;padding:0 6px}
${BAR}.flex-row-reverse [data-product-price]{direction:rtl}
${BAR} [data-product-price]::before{grid-column:1;max-width:100%;font:600 13px/1.5 var(--bk-font-body);opacity:.82;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${BAR} [data-product-price] s{grid-column:2;display:block;width:min-content;height:1.5em;overflow:hidden;color:inherit;opacity:.55;font-size:12.5px;font-weight:700;line-height:1.5}
${BAR} [data-product-price]>span{grid-column:1/-1;color:inherit;font-size:min(24px,6.15vw);line-height:1.25}
${BAR} [data-sticky-secondary]{background:rgba(255,255,255,.1);border:0;color:#fff;border-radius:21px}
${SHOP} [data-pdp-layout=express] :is(input,[data-address-box]>label,[data-receipt]){background-color:#fffdf8}
`;

/** Keeps the bar with the first screen it lies on: still while that screen is
 *  pinned, up and away with it when it leaves. */
function useStaysWithRoom(onRoom: boolean) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    const zone = document.querySelector<HTMLElement>("[data-rh-zone]");
    if (!onRoom || !el || !zone) return;
    const room = zone.querySelector<HTMLElement>("[data-rh-stage]") ?? zone;
    let frame = 0;
    const place = () => {
      frame = 0;
      const up = Math.min(0, zone.getBoundingClientRect().bottom - room.offsetHeight);
      el.style.transform = up < 0 ? `translate3d(0,${up.toFixed(1)}px,0)` : "";
      // Gone with the room: out of reach of a tap or the Tab key as well.
      el.style.visibility = up < -el.offsetHeight - 24 ? "hidden" : "";
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      el.style.transform = "";
      el.style.visibility = "";
    };
  }, [onRoom]);
  return bar;
}

function CartButton({ locale }: { locale: LocaleCode }) {
  const count = useCartCount();
  const bumped = useCartBump();
  return (
    <StoreLink href="/cart" data-header-cart="" aria-label={`${chromeString("cart", locale)} (${count})`} className="rh-ib">
      <BagIcon size={20} />
      {count > 0 && (
        <span
          data-cart-count=""
          className={cn(
            "absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bk-primary px-1 text-[11px] font-bold tabular-nums text-bk-on-primary transition-transform duration-bk-fast motion-reduce:transition-none",
            bumped && "scale-125",
          )}
        >
          {count}
        </span>
      )}
    </StoreLink>
  );
}

function MenuButton({ h, className }: { h: ReturnType<typeof useLookHeader>; className?: string }) {
  const line = "absolute inset-x-0 h-[2.4px] rounded-full bg-current transition-transform duration-bk-base motion-reduce:transition-none";
  return (
    <button
      ref={h.toggleRef as RefObject<HTMLButtonElement>}
      type="button"
      onClick={h.toggle}
      aria-label={chromeString(h.open ? "close" : "menu", h.locale)}
      aria-expanded={h.open}
      aria-controls={h.sheetId}
      className={cn("rh-ib", className)}
    >
      {/* Two bars that cross into an X. */}
      <span aria-hidden="true" className="relative block h-[9px] w-[14px]">
        <span className={cn(line, "top-0", h.open && "translate-y-[3.3px] rotate-45")} />
        <span className={cn(line, "bottom-0", h.open && "-translate-y-[3.3px] -rotate-45")} />
      </span>
    </button>
  );
}

export function RihlaHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  const { page_id, page_section_types } = p.ctx.runtime;
  const onRoom = p.overHero || (page_id === "product" && page_section_types?.[0] === "scent_journey");
  const bar = useStaysWithRoom(onRoom);
  return (
    <header data-look-header={ID} className={cn("z-40 w-full", onRoom ? "absolute inset-x-0 top-0 text-white" : "relative bg-bk-surface text-bk-ink")}>
      <style href={`bk-${ID}`} precedence="bk-sections">
        {SKIN}
      </style>
      <div
        ref={bar}
        className={cn("relative z-20 mx-auto flex h-[68px] w-full items-center justify-between px-3.5", onRoom ? "max-w-[430px]" : "max-w-[80rem] lg:px-8", h.rtl && "flex-row-reverse")}
      >
        <Wordmark h={h} className="gap-[9px] text-[21px] font-extrabold" logoClassName="h-[38px] w-[38px]" />
        {!onRoom && <NavRow h={h} linkClassName="text-base font-bold" />}
        <div className={cn("flex items-center gap-2", h.rtl && "flex-row-reverse")}>
          {p.props.show_cart && <CartButton locale={h.locale} />}
          <MenuButton h={h} className={onRoom ? undefined : "lg:hidden"} />
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function RihlaFooter(p: LookFooterProps) {
  return (
    <LookFooterFrame
      p={p}
      className="bg-bk-secondary text-bk-on-secondary"
      nameClassName="text-4xl font-extrabold lg:text-6xl"
      buttonClassName="bg-bk-primary text-bk-on-primary"
      ask={say(p.ctx.runtime.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
    />
  );
}
