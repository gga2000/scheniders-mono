"use client";

// Enamel's header is the shop's awning: a painted band with the name on it
// and scallops hanging over the page. The footer is the shop floor, black
// and white squares in the shop's own two colours, with the name on a plate.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, FOOT_COLUMN, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { flow, nameFit, t2String } from "../kit";
import { Paint } from "../paint";
import { ENAMEL_CSS, ENAMEL_PARTS } from "./css";

const ICON = "grid h-12 w-12 place-items-center";
const LINK = "inline-flex min-h-12 items-center whitespace-nowrap font-bk-body text-[16px] font-medium underline-offset-8 hover:underline";

export function EnamelHeader({ props, ctx, categories }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  return (
    <header className={cn("relative bg-bk-primary text-bk-on-primary", flow(locale))}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <style href="bk-t2-enamel" precedence="bk-sections">
        {ENAMEL_CSS}
      </style>
      <div className="mx-auto grid h-[68px] max-w-[92rem] grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 lg:h-24 lg:px-8">
        <div className="flex items-center gap-8">
          <button
            ref={bar.toggleRef}
            type="button"
            onClick={bar.toggle}
            aria-expanded={bar.open}
            aria-controls={bar.sheetId}
            aria-label={t2String("menu", locale)}
            className={cn(ICON, "lg:hidden")}
          >
            <T2Icon name="menu" className="h-6 w-6" />
          </button>
          <nav aria-label={t2String("menu", locale)} className="hidden gap-8 lg:flex">
            {bar.links.map((l) => (
              <StoreLink key={l.href + l.label} href={l.href} className={LINK}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
        </div>
        <StoreLink href="/" className="flex min-w-0 items-center gap-3">
          {bar.logo && <Image src={bar.logo} alt="" width={40} height={40} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-10 w-10 rounded-full bg-bk-surface object-cover" />}
          <span translate="no" className={cn("text-center font-bk-display font-bold leading-[1.5]", nameFit(bar.name, "text-[28px] lg:text-[42px]", "text-[19px] lg:text-[30px]"))}>
            {bar.name}
          </span>
        </StoreLink>
        <div className="flex items-center justify-end lg:gap-3">
          {props.show_search && (
            <StoreLink href="/search" aria-label={t2String("search", locale)} className={cn(ICON, "hidden lg:grid")}>
              <T2Icon name="search" className="h-6 w-6" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={t2String("cart", locale)} className={cn(ICON, "relative")}>
              <T2Icon name="bag" className="h-6 w-6" />
              {bar.count > 0 && (
                <bdi className="absolute end-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-bk-surface px-1 font-bk-body text-[12px] font-bold tabular-nums text-bk-ink">{bar.count}</bdi>
              )}
            </StoreLink>
          )}
        </div>
      </div>
      <span aria-hidden="true" className="en-awning pointer-events-none absolute inset-x-0 top-full -mt-px" />
      <MenuPanel bar={bar} className="bg-bk-surface-alt text-bk-ink">
        <div className="flex h-[68px] shrink-0 items-center justify-between bg-bk-primary px-2 text-bk-on-primary">
          <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={ICON}>
            <T2Icon name="close" className="h-6 w-6" />
          </button>
          <StoreLink href="/search" onClick={bar.close} aria-label={t2String("search", locale)} className={ICON}>
            <T2Icon name="search" className="h-6 w-6" />
          </StoreLink>
        </div>
        <span aria-hidden="true" className="en-awning -mt-px block shrink-0" />
        <ul className="flex flex-col items-center gap-3 px-6 py-8">
          {categories.slice(0, 8).map((c) => (
            <li key={c.href} className="w-full max-w-sm">
              <StoreLink href={c.href} onClick={bar.close} className="en-plate flex min-h-16 items-center justify-center gap-2 px-8 font-bk-display text-[26px] font-semibold text-bk-primary-text">
                {c.label}
              </StoreLink>
            </li>
          ))}
          {bar.links.map((l) => (
            <li key={l.href + l.label}>
              <StoreLink href={l.href} onClick={bar.close} className="inline-flex min-h-12 items-center font-bk-body text-[18px] font-medium">
                {l.label}
              </StoreLink>
            </li>
          ))}
        </ul>
      </MenuPanel>
    </header>
  );
}

export function EnamelFooter({ props, ctx }: LookFooterProps) {
  const f = shopFacts(props, ctx);
  const { locale } = f;
  return (
    <footer className={cn("mt-20", flow(locale))}>
      <div className="en-floor relative h-44 lg:h-[220px]">
        <div className="absolute inset-0 grid place-items-center px-6">
          <p translate="no" className={cn("en-plate max-w-full px-12 py-3 text-center font-bk-display font-bold text-bk-primary-text lg:px-20", nameFit(f.name, "text-[clamp(36px,11vw,84px)] leading-[1.5]", "text-[clamp(24px,6.6vw,54px)]"))}>
            {f.name}
          </p>
        </div>
      </div>
      <div className="bg-bk-primary text-bk-on-primary">
        <div className="mx-auto max-w-[92rem] px-6 py-12 lg:px-8 lg:py-16">
          <div className="lg:flex lg:items-end lg:justify-between lg:gap-12">
            {f.tagline && (
              <p data-i18n-field="tagline_i18n" className="max-w-xl text-balance font-bk-display text-[28px] font-semibold leading-[1.55] lg:text-[40px]">
                {f.tagline}
              </p>
            )}
            <p className="mt-6 flex flex-wrap gap-3 lg:mt-0">
              {f.whatsapp && (
                <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center rounded-full bg-bk-surface px-7 font-bk-body text-[17px] font-bold text-bk-ink">
                  {t2String("whatsapp", locale)}
                </a>
              )}
              {f.phone && (
                <a href={f.phone.href} className="inline-flex min-h-14 items-center rounded-full border-2 border-current px-7 font-bk-body text-[17px] font-bold tabular-nums">
                  <bdi>{f.phone.text}</bdi>
                </a>
              )}
            </p>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
            {f.columns.map((c) => (
              <nav key={c.heading} aria-label={c.heading} className={FOOT_COLUMN}>
                <p className="font-bk-display text-[20px] font-semibold">{c.heading}</p>
                {c.links.map((l) => (
                  <StoreLink key={l.href} href={l.href} className="flex min-h-11 items-center font-bk-body text-[15px] underline-offset-4 hover:underline">
                    {l.label}
                  </StoreLink>
                ))}
              </nav>
            ))}
            <FactLines facts={f} className="font-bk-body text-sm leading-relaxed" linkClassName="rounded-full border border-current" />
          </div>
          <Newsletter props={props} ctx={ctx} />
          <p className="mt-10 flex flex-wrap justify-between gap-2 border-t border-current/30 pt-5 font-bk-body text-[13px]">
            <span>{f.rights}</span>
            {f.cod && <span>{t2String("cod", locale)}</span>}
          </p>
        </div>
      </div>
    </footer>
  );
}
