"use client";

// Dawn's header and footer. On the home page the bar lies on the sky with
// no ground of its own; anywhere else it is a plain bar. The skin here also
// turns the whole store to evening while the routine shows the night.

import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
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
import { baseSkin } from "../skin";
import { say } from "../shared";

const SKIN = `${baseSkin("999px")}
[data-store-root]{transition:background-color 900ms ease}
[data-store-root] :is(section,header,footer){transition:background-color 900ms ease,color 700ms ease}
[data-store-root][data-dawn-dusk]{--bk-surface:#241026!important;--bk-surface-alt:#34193a!important;--bk-ink:#fbeadf!important;--bk-ink-soft:rgb(251 234 223 / .74)!important;--bk-ink-faint:rgb(251 234 223 / .5)!important;--bk-divider:rgb(251 234 223 / .16)!important;--bk-primary:#fbeadf!important;--bk-on-primary:#3a1838!important;--bk-danger:#ff9d92!important;--bk-accent:#4a1f47!important;--bk-on-accent:#fbeadf!important}
[data-store-root] [data-look-header=dawn][data-over]{color:#3a1838}
[data-store-root][data-dawn-dusk] [data-look-header=dawn][data-over]{color:#fbeadf}
@media (prefers-reduced-motion:reduce){[data-store-root],[data-store-root] :is(section,header,footer){transition:none}}
`;

export function DawnHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  const over = h.isHome && !h.open;
  return (
    <header
      data-look-header="dawn"
      data-over={over ? "" : undefined}
      className={cn("z-40 w-full text-bk-ink", h.isHome ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}
    >
      <style href="bk-t3_dawn" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-3 lg:h-20 lg:px-8", h.rtl && "[direction:rtl]")}>
        <div className="flex items-center">
          <MenuButton h={h} className="lg:hidden" />
          <NavRow h={h} className="[direction:ltr]" />
        </div>
        <Wordmark h={h} className="max-w-[52vw] text-2xl font-medium [direction:ltr] lg:text-3xl" />
        <div className="flex items-center justify-end">
          {p.props.show_search && <SearchButton locale={h.locale} className="hidden sm:flex" />}
          {p.props.show_cart && <CartButton locale={h.locale} />}
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function DawnFooter(p: LookFooterProps) {
  const f = useFooterFacts(p);
  const align = f.rtl ? "items-end text-right" : "items-start text-left";
  return (
    <footer className="bg-bk-secondary text-bk-on-secondary">
      <div className="mx-auto max-w-6xl px-6 pb-28 pt-14 lg:px-8 lg:pb-14 lg:pt-20">
        <div className={cn("flex flex-col gap-10 lg:flex-row lg:justify-between", f.rtl && "lg:flex-row-reverse")}>
          <div className={cn("flex max-w-md flex-col gap-4", align)}>
            <p translate="no" className="font-bk-display text-[clamp(3rem,15vw,6rem)] font-medium leading-none">{f.wordmark}</p>
            {f.tagline && <p className="leading-relaxed opacity-80">{f.tagline}</p>}
            {(f.waHref || f.phoneHref) && (
              <div className={cn("mt-2 flex flex-wrap gap-2", f.rtl && "flex-row-reverse")}>
                {f.waHref && (
                  <a href={f.waHref} target="_blank" rel="noopener noreferrer" className={cn("flex h-12 items-center gap-2 rounded-full bg-[#fbeadf] px-5 font-semibold text-[#3a1838]", f.rtl && "flex-row-reverse", PRESSABLE)}>
                    <WhatsAppIcon className="h-5 w-5" />
                    {say(f.locale, "اسألينا واتساب", "Ask us on WhatsApp")}
                  </a>
                )}
                {f.phoneHref && (
                  <a href={f.phoneHref} className={cn("flex h-12 items-center gap-2 rounded-full border border-current/40 px-5 font-semibold", f.rtl && "flex-row-reverse", PRESSABLE)}>
                    <MaterialIcon name="call" className="text-lg" />
                    <bdi className="tabular-nums">{f.phoneText}</bdi>
                  </a>
                )}
              </div>
            )}
          </div>
          <div className={cn("flex flex-col gap-6", align)}>
            <FooterLinks f={f} className={cn("grid grid-cols-2 gap-x-10", f.rtl && "[direction:rtl]")} linkClassName="flex-row opacity-90 hover:opacity-100" />
            <FooterSocials f={f} />
          </div>
        </div>
        <FooterNewsletter {...p} />
        <FooterFinePrint f={f} className="mt-12 border-t border-current/15 pt-5" />
      </div>
    </footer>
  );
}
