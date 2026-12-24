"use client";

// Blocks' header rides on the hero's sky at home and on the yellow floor
// everywhere else. The footer spells the shop's name in letter blocks when
// it is short enough to stand on one row, and as one long block otherwise.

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
import { say, spelledRtl } from "../shared";
import { baseSkin } from "../skin";
import { paintAt } from "./paint";

const SKIN = `${baseSkin("1rem")}
[data-store-root] :is(input:not([type=tel]),select,textarea){border-radius:.875rem!important}
[data-store-root]{--bk-on-primary:#fffaf0}
`;

export function BlocksHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header className={cn("relative z-40 w-full text-bk-ink", h.isHome ? "bg-[#5cbcf6]" : "bg-bk-surface")}>
      <style href="bk-t3_blocks" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto flex h-[4.5rem] max-w-6xl items-center gap-2 px-4 lg:h-24 lg:px-8", h.rtl && "[direction:rtl]")}>
        <Wordmark h={h} className="flex min-h-11 items-center rounded-xl bg-[#1656c4] px-4 font-bk-display text-2xl font-extrabold leading-none text-[#fffaf0] shadow-[0_5px_0_#0e3c8d] [direction:ltr] lg:text-3xl" />
        <NavRow h={h} className="mx-auto [direction:ltr]" linkClassName="font-bold" />
        <div className="ms-auto flex items-center lg:ms-0">
          {p.props.show_search && <SearchButton locale={h.locale} />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="bg-[#e8382b] text-[#fffaf0]" />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function BlocksFooter(p: LookFooterProps) {
  const f = useFooterFacts(p);
  const g = { ...f, rtl: false };
  const letters = Array.from(f.wordmark);
  const spelled = letters.length <= 8 && !/\s/.test(f.wordmark);
  return (
    <footer className="overflow-hidden bg-bk-secondary text-bk-on-secondary">
      <div className={cn("mx-auto max-w-6xl px-5 pb-28 pt-14 lg:px-8 lg:pb-12 lg:pt-20", f.rtl ? "text-right [direction:rtl]" : "text-left")}>
        <p aria-label={f.wordmark} className={cn("flex gap-1.5 font-bk-display font-extrabold leading-none lg:gap-3", spelledRtl(f.wordmark) ? "[direction:rtl]" : "[direction:ltr]")}>
          {spelled ? (
            letters.map((l, i) => {
              const paint = paintAt(i);
              return (
                <span
                  key={i}
                  aria-hidden="true"
                  className="flex aspect-square min-w-0 max-w-28 flex-1 items-center justify-center rounded-[18%] text-[min(9vw,4.5rem)]"
                  style={{ backgroundColor: paint.face, color: paint.ink, boxShadow: `0 8px 0 ${paint.side}`, rotate: `${[-3, 2, -1, 3][i % 4]}deg` }}
                >
                  {l}
                </span>
              );
            })
          ) : (
            <span aria-hidden="true" className="rounded-2xl bg-[#e8382b] px-6 py-5 text-4xl leading-tight text-[#fffaf0] shadow-[0_8px_0_#a8231a] lg:text-6xl">{f.wordmark}</span>
          )}
        </p>
        <div className="mt-12 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col items-start gap-5">
            {f.tagline && <p className="max-w-sm text-lg font-medium leading-relaxed">{f.tagline}</p>}
            {f.waHref && (
              <a href={f.waHref} target="_blank" rel="noopener noreferrer" className={cn("flex min-h-12 items-center gap-2.5 rounded-2xl bg-[#ffd33d] px-6 font-bold text-[#0f1e4a] shadow-[0_6px_0_#c99a00]", PRESSABLE)}>
                <WhatsAppIcon className="h-5 w-5" />
                {say(f.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
              </a>
            )}
            {f.phoneHref && <a href={f.phoneHref} className="flex min-h-11 items-center text-xl font-bold tabular-nums"><bdi>{f.phoneText}</bdi></a>}
            <FooterSocials f={g} />
          </div>
          <FooterLinks f={g} className="grid grid-cols-2 content-start gap-x-8" linkClassName="font-semibold" />
        </div>
        <div className="[direction:ltr]">
          <FooterNewsletter {...p} />
          <FooterFinePrint f={f} className="mt-10" />
        </div>
      </div>
    </footer>
  );
}
