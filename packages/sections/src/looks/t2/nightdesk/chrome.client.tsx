"use client";

// Night desk's header and footer. The header is only words: it lies on the
// dark photo at the top of the home page and gets a ground, and a line of
// light under it, once the page moves. The footer is the end of the room:
// the name, and the light standing beside it.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { flow, nameFit, t2String } from "../kit";
import { Paint } from "../paint";
import { NIGHT_CSS, NIGHT_PARTS } from "./css";

const WORD = "inline-flex min-h-12 items-center font-bk-body text-[16px] font-medium text-bk-ink";

export function NightHeader({ props, ctx, categories }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  const bare = bar.isHome && !bar.scrolled;
  return (
    <header className={cn("relative transition-colors duration-300 motion-reduce:transition-none", bare ? "bg-transparent" : "bg-bk-surface/95", flow(locale))}>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <style href="bk-t2-nightdesk" precedence="bk-sections">
        {NIGHT_CSS}
      </style>
      <div className="mx-auto grid h-16 max-w-[96rem] grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 lg:h-20 lg:px-10">
        <div className="flex items-center gap-8">
          <button ref={bar.toggleRef} type="button" onClick={bar.toggle} aria-expanded={bar.open} aria-controls={bar.sheetId} className={cn(WORD, "lg:hidden")}>
            {t2String("menu", locale)}
          </button>
          <nav aria-label={t2String("menu", locale)} className="hidden gap-8 lg:flex">
            {bar.links.map((l) => (
              <StoreLink key={l.href + l.label} href={l.href} className={cn(WORD, "whitespace-nowrap transition-colors hover:text-bk-primary")}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
        </div>
        <StoreLink href="/" className="flex min-w-0 items-center gap-2.5">
          {bar.logo && <Image src={bar.logo} alt="" width={30} height={30} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-[30px] w-[30px] object-cover" />}
          <span translate="no" className={cn("text-center font-bk-display font-bold leading-none text-bk-ink", nameFit(bar.name, "text-[22px] lg:text-[28px]", "text-[16px] lg:text-[22px]"))}>
            {bar.name}
          </span>
        </StoreLink>
        <div className="flex items-center justify-end gap-6">
          {props.show_search && (
            <StoreLink href="/search" className={cn(WORD, "hidden lg:inline-flex")}>
              {t2String("search", locale)}
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" className={cn(WORD, "gap-2")}>
              {t2String("cart", locale)}
              {bar.count > 0 && <bdi className="font-bk-display text-[19px] font-bold tabular-nums text-bk-primary">{bar.count}</bdi>}
            </StoreLink>
          )}
        </div>
      </div>
      <span aria-hidden="true" className={cn("nd-beam absolute inset-x-0 bottom-0 h-px transition-opacity duration-500 motion-reduce:transition-none", bare ? "opacity-0" : "opacity-60")} />
      <MenuPanel bar={bar} className="bg-bk-surface">
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <button type="button" onClick={bar.close} className={WORD}>
            {t2String("close", locale)}
          </button>
          <StoreLink href="/search" onClick={bar.close} className={cn(WORD, "gap-2")}>
            {t2String("search", locale)}
            <T2Icon name="search" className="h-[18px] w-[18px]" />
          </StoreLink>
        </div>
        <div className="flex flex-1 gap-6 px-5 py-6">
          <span aria-hidden="true" className="nd-beam w-[3px] shrink-0 rounded-full" />
          <ul className="flex-1">
            {[...categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label, count: c.count, big: true })), ...bar.links.map((l) => ({ ...l, count: 0, big: categories.length === 0 }))].map((l) => (
              <li key={l.href + l.label}>
                <StoreLink
                  href={l.href}
                  onClick={bar.close}
                  className={cn("flex items-baseline gap-3 text-bk-ink", l.big ? "py-1.5 font-bk-display text-[40px] font-bold leading-[1.3]" : "min-h-12 pt-3 font-bk-body text-[17px]")}
                >
                  {l.label}
                  {l.count > 0 && <bdi className="font-bk-body text-sm font-medium tabular-nums text-bk-ink-soft">{l.count}</bdi>}
                </StoreLink>
              </li>
            ))}
          </ul>
        </div>
      </MenuPanel>
    </header>
  );
}

export function NightFooter({ props, ctx }: LookFooterProps) {
  const f = shopFacts(props, ctx);
  const { locale } = f;
  return (
    <footer className={cn("relative mt-16 overflow-hidden text-bk-ink", flow(locale))}>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: "radial-gradient(90% 70% at 88% 100%, color-mix(in srgb, var(--bk-primary) 34%, transparent), transparent 70%)" }}
      />
      <div className="relative mx-auto flex max-w-[96rem] gap-6 px-5 pb-10 pt-4 lg:gap-14 lg:px-10 lg:pb-16">
        <span aria-hidden="true" className="nd-beam nd-grow w-[3px] shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <p translate="no" className="break-words font-bk-display text-[clamp(52px,17vw,180px)] font-bold leading-[1.15]">
            {f.name}
          </p>
          {f.tagline && (
            <p data-i18n-field="tagline_i18n" className="mt-2 max-w-md font-bk-body text-[17px] leading-relaxed text-bk-ink-soft">
              {f.tagline}
            </p>
          )}
          <p className="mt-6 flex flex-wrap gap-x-8 gap-y-1">
            {f.whatsapp && (
              <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center border-b-2 border-bk-primary font-bk-display text-[24px] font-semibold">
                {t2String("whatsapp", locale)}
              </a>
            )}
            {f.phone && (
              <a href={f.phone.href} className="inline-flex min-h-12 items-center font-bk-display text-[24px] font-semibold tabular-nums">
                <bdi>{f.phone.text}</bdi>
              </a>
            )}
          </p>
          <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
            {f.columns.map((c) => (
              <nav key={c.heading} aria-label={c.heading}>
                <p className="font-bk-body text-[13px] text-bk-ink-soft">{c.heading}</p>
                {c.links.map((l) => (
                  <StoreLink key={l.href} href={l.href} className="flex min-h-11 items-center font-bk-body text-[15px] transition-colors hover:text-bk-primary">
                    {l.label}
                  </StoreLink>
                ))}
              </nav>
            ))}
            <FactLines facts={f} className="font-bk-body text-sm leading-relaxed text-bk-ink-soft" linkClassName="border border-bk-ink/25" />
          </div>
          <Newsletter props={props} ctx={ctx} />
          <p className="mt-10 flex flex-wrap justify-between gap-2 font-bk-body text-[13px] text-bk-ink-soft">
            <span>{f.rights}</span>
            {f.cod && <span>{t2String("cod", locale)}</span>}
          </p>
        </div>
      </div>
    </footer>
  );
}
