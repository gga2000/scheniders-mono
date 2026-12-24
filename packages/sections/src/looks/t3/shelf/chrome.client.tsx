"use client";

// Shelf's header and footer. The search field is always in sight: a
// shopper with a name in mind types it before anything else. The footer
// leads with the number to call.

import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { StoreLink, useStoreBase } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import {
  CartButton,
  FooterFinePrint,
  FooterLinks,
  FooterNewsletter,
  FooterSocials,
  MenuButton,
  Wordmark,
  useFooterFacts,
  useLookHeader,
} from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";

const SKIN = `${baseSkin("0.75rem")}`;

export function ShelfHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  const base = useStoreBase();
  const placeholder = say(h.locale, "اكتب اسم المنتج", "Type a product name");
  return (
    <header className="relative z-40 w-full bg-bk-primary text-bk-on-primary">
      <style href="bk-t3_shelf" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto flex max-w-6xl flex-wrap items-center gap-x-1 px-4 pb-3 pt-1.5 lg:flex-nowrap lg:gap-x-5 lg:px-8 lg:py-4", h.rtl && "[direction:rtl]", h.open && "bg-bk-primary")}>
        <Wordmark h={h} className="text-xl font-bold [direction:ltr] lg:text-2xl" />
        <div className="ms-auto flex items-center lg:order-3 lg:ms-0">
          <nav className="hidden items-center lg:flex">
            {h.navLinks.slice(1).map((l) => (
              <StoreLink key={l.href} href={l.href} className="flex min-h-11 items-center px-3 text-sm font-semibold">
                {l.label}
              </StoreLink>
            ))}
          </nav>
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="bg-bk-accent text-bk-on-accent" />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
        {p.props.show_search && !h.open && (
          <form action={`${base}/search`} method="get" role="search" className="min-w-0 basis-full lg:order-2 lg:flex-1 lg:basis-auto">
            <label className="flex h-12 items-center gap-2 rounded-xl bg-bk-surface-alt px-3.5 text-bk-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bk-accent">
              <MaterialIcon name="search" className="text-2xl text-bk-primary" />
              <input type="search" name="q" enterKeyHint="search" placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-bk-ink-soft" />
            </label>
          </form>
        )}
      </div>
      <div className="text-bk-ink">{h.drawer}</div>
    </header>
  );
}

export function ShelfFooter(p: LookFooterProps) {
  const f = useFooterFacts(p);
  const g = { ...f, rtl: false };
  return (
    <footer className="bg-bk-secondary text-bk-on-secondary">
      <div className={cn("mx-auto max-w-6xl px-5 pb-28 pt-12 lg:px-8 lg:pb-12 lg:pt-16", f.rtl ? "text-right [direction:rtl]" : "text-left")}>
        <div className="grid gap-9 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <div>
            <p className="text-xl font-bold">{f.wordmark}</p>
            {f.tagline && <p className="mt-1 max-w-sm leading-relaxed opacity-80">{f.tagline}</p>}
            {f.phoneHref && (
              <a href={f.phoneHref} className="mt-5 block text-[clamp(2.2rem,11vw,4rem)] font-bold leading-tight tabular-nums">
                <bdi>{f.phoneText}</bdi>
              </a>
            )}
            {f.waHref && (
              <a href={f.waHref} target="_blank" rel="noopener noreferrer" className={cn("mt-4 inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-bk-accent px-6 font-bold text-bk-on-accent", PRESSABLE)}>
                <WhatsAppIcon className="h-5 w-5" />
                {say(f.locale, "اسألنا واتساب", "Ask us on WhatsApp")}
              </a>
            )}
          </div>
          <div className="flex flex-col gap-6">
            <FooterLinks f={g} className="grid grid-cols-2 gap-x-6" linkClassName="opacity-90 hover:opacity-100" />
            <FooterSocials f={g} />
          </div>
        </div>
        <div className="[direction:ltr]">
          <FooterNewsletter {...p} />
          <FooterFinePrint f={f} className="mt-10 border-t border-current/15 pt-5" />
        </div>
      </div>
    </footer>
  );
}
