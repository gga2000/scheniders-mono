"use client";

// Quilt's header is a sewn label: the shop's name in the middle, a line of
// stitches under it. The footer is the quilt's hem: a row of patches with
// the ways to reach the shop.

import { WhatsAppIcon } from "../../../helpers/primitives";
import { cn, PRESSABLE } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import {
  CartButton,
  FooterFinePrint,
  FooterLinks,
  FooterNewsletter,
  FooterSocials,
  MenuButton,
  NavRow,
  SearchButton,
  Wordmark,
  useFooterFacts,
  useLookHeader,
} from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";
import { FABRIC_CSS } from "./fabric";

const SKIN = `${baseSkin("0.375rem")}${FABRIC_CSS}`;

export function QuiltHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header className="relative z-40 w-full bg-bk-surface-alt text-bk-ink">
      <style href="bk-t3_quilt" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-[4.25rem] grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-24 lg:px-10", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr]" />
        </div>
        <Wordmark h={h} className="font-bk-display text-[1.7rem] font-bold leading-normal [direction:ltr] lg:text-4xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-1.5 border-b-2 border-dashed border-bk-primary/45" />
      {h.drawer}
    </header>
  );
}

export function QuiltFooter(p: LookFooterProps) {
  const f = useFooterFacts(p);
  const g = { ...f, rtl: false };
  return (
    <footer className="bg-bk-secondary text-bk-on-secondary">
      <div aria-hidden="true" className="grid h-[25vw] grid-cols-4 lg:h-[12.5vw] lg:grid-cols-8">
        {["print-stripe", "bg-[#b9c9a8]", "print-dots", "print-gingham", "bg-[#eec2b5]", "print-stripe", "bg-[#a9c4dd]", "print-dots"].map((c, i) => (
          <span key={i} className={cn("patch", c, i > 3 && "hidden lg:block")} />
        ))}
      </div>
      <div className={cn("mx-auto max-w-6xl px-6 pb-28 pt-12 lg:px-8 lg:pb-12 lg:pt-16", f.rtl ? "text-right [direction:rtl]" : "text-left")}>
        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col items-start gap-5">
            <p className="font-bk-display text-4xl font-bold leading-normal lg:text-5xl lg:leading-normal">{f.wordmark}</p>
            {f.tagline && <p className="max-w-sm leading-relaxed opacity-85">{f.tagline}</p>}
            {f.waHref && (
              <a href={f.waHref} target="_blank" rel="noopener noreferrer" className={cn("flex min-h-12 items-center gap-2.5 rounded-md bg-bk-accent px-6 font-bold text-bk-on-accent", PRESSABLE)}>
                <WhatsAppIcon className="h-5 w-5" />
                {say(f.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
              </a>
            )}
            {f.phoneHref && <a href={f.phoneHref} className="flex min-h-11 items-center text-xl tabular-nums"><bdi>{f.phoneText}</bdi></a>}
            <FooterSocials f={g} />
          </div>
          <FooterLinks f={g} className="grid grid-cols-2 content-start gap-x-8" linkClassName="border-b-2 border-dashed border-current/25 opacity-95" />
        </div>
        <div className="[direction:ltr]">
          <FooterNewsletter {...p} />
          <FooterFinePrint f={f} className="mt-10" />
        </div>
      </div>
    </footer>
  );
}
