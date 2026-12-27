"use client";

// Volt's header and footer: four loose tiles on the silver ground (menu,
// name, search, cart), and a footer that ends on the shop's name set as wide
// as the page.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, FOOT_COLUMN, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { flow, INK_EDGE, nameFit, oneLine, t2String, TITLE_BOX } from "../kit";
import { Paint } from "../paint";
import { isCutOut } from "../pic";
import { VOLT_CSS, VOLT_PARTS } from "./css";

const TILE =
  "flex h-14 items-center justify-center rounded-[18px] bg-bk-surface-alt text-bk-ink transition-transform duration-bk-fast active:scale-95 motion-reduce:transition-none";

export function VoltHeader({ props, ctx, categories }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  // No backdrop blur: a filtered header would trap the full-screen menu in it.
  return (
    <header className={cn("bg-bk-surface", flow(locale))}>
      <Paint look="volt" css={VOLT_PARTS} />
      <style href="bk-t2-volt" precedence="bk-sections">
        {VOLT_CSS}
      </style>
      <div className="mx-auto flex max-w-[92rem] gap-1.5 px-2 pb-1.5 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] lg:px-4">
        <button
          ref={bar.toggleRef}
          type="button"
          onClick={bar.toggle}
          aria-expanded={bar.open}
          aria-controls={bar.sheetId}
          aria-label={t2String("menu", locale)}
          className={cn(TILE, "w-14 shrink-0 lg:hidden")}
        >
          <T2Icon name="menu" />
        </button>
        <StoreLink href="/" className={cn(TILE, "min-w-0 flex-1 justify-start gap-2.5 px-4 lg:flex-none lg:px-6")}>
          {bar.logo && (
            <Image src={bar.logo} alt="" width={32} height={32} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-8 w-8 rounded-[10px] object-cover" />
          )}
          <span translate="no" className={cn("font-bk-display font-bold leading-none", nameFit(bar.name, "text-[19px]", "text-[13.5px] lg:text-[17px]"))}>
            {bar.name}
          </span>
        </StoreLink>
        <nav aria-label={t2String("menu", locale)} className={cn(TILE, "hidden flex-1 justify-start gap-8 px-7 active:scale-100 lg:flex")}>
          {[...bar.links, ...categories.slice(0, 4).map((c) => ({ href: c.href, label: c.label }))].map((l) => (
            <StoreLink key={l.href + l.label} href={l.href} className="whitespace-nowrap font-bk-body text-[15px] font-medium underline-offset-[6px] hover:underline">
              {l.label}
            </StoreLink>
          ))}
        </nav>
        {props.show_search && (
          <StoreLink href="/search" aria-label={t2String("search", locale)} className={cn(TILE, "w-14 shrink-0")}>
            <T2Icon name="search" />
          </StoreLink>
        )}
        {props.show_cart && (
          <StoreLink
            href="/cart"
            aria-label={`${t2String("cart", locale)} (${bar.count})`}
            className={cn(TILE, "min-w-14 shrink-0 gap-2 px-4", bar.count > 0 && "bg-bk-primary text-bk-on-primary")}
          >
            <T2Icon name="bag" />
            {bar.count > 0 && <bdi className="font-bk-display text-[17px] font-bold tabular-nums">{bar.count}</bdi>}
          </StoreLink>
        )}
      </div>
      <MenuPanel bar={bar} className="gap-1.5 bg-bk-surface p-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))]">
        <div className="flex gap-1.5">
          <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={cn(TILE, "w-14 bg-bk-ink text-bk-surface")}>
            <T2Icon name="close" />
          </button>
          <StoreLink href="/search" onClick={bar.close} className={cn(TILE, "flex-1 justify-start gap-3 px-5 font-bk-body text-base text-bk-ink-soft")}>
            <T2Icon name="search" />
            {t2String("search", locale)}
          </StoreLink>
        </div>
        <ul className="grid grid-cols-2 gap-1.5">
          {(categories.length > 0
            ? categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label, image: c.image }))
            : [{ href: "/products", label: t2String("all", locale), image: null }]
          ).map((c, i, all) => (
            <li key={c.href} className={cn(i === 0 && all.length % 2 === 1 && "col-span-2")}>
              <StoreLink href={c.href} onClick={bar.close} className="relative flex h-32 items-start overflow-hidden rounded-[18px] bg-bk-surface-alt p-4 font-bk-display text-lg font-bold leading-tight">
                {c.label}
                {c.image && (
                  <Image src={c.image} alt="" width={120} height={120} unoptimized={!isOptimizableImageHost(c.image)} className={cn("absolute end-0", isCutOut(c.image) ? "-bottom-3 h-24 w-24 object-contain mix-blend-multiply" : "bottom-0 h-20 w-20 rounded-ss-[18px] object-cover")} />
                )}
              </StoreLink>
            </li>
          ))}
        </ul>
        <ul className="rounded-[18px] bg-bk-surface-alt px-5">
          {bar.links.map((l) => (
            <li key={l.href + l.label} className="border-b border-bk-ink/10 last:border-0">
              <StoreLink href={l.href} onClick={bar.close} className="flex min-h-14 items-center justify-between font-bk-body text-[17px] font-medium">
                {l.label}
                <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4 opacity-50" />
              </StoreLink>
            </li>
          ))}
        </ul>
      </MenuPanel>
    </header>
  );
}

export function VoltFooter({ props, ctx }: LookFooterProps) {
  const f = shopFacts(props, ctx);
  const { locale } = f;
  return (
    <footer className={cn("px-2 pb-2 pt-1.5 lg:px-4 lg:pb-4", flow(locale))}>
      <div className="mx-auto max-w-[92rem] overflow-hidden rounded-[28px] bg-bk-ink text-bk-surface">
        <div className="grid gap-10 p-6 lg:grid-cols-[1.2fr_2fr] lg:p-12">
          <div>
            {f.tagline && (
              <p data-i18n-field="tagline_i18n" className="max-w-[22ch] font-bk-display text-[26px] font-bold leading-[1.35]">
                {f.tagline}
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-2">
              {f.whatsapp && (
                <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className={cn("inline-flex min-h-12 items-center rounded-full bg-bk-primary px-6 font-bk-body text-[15px] font-bold text-bk-on-primary", INK_EDGE)}>
                  {t2String("whatsapp", locale)}
                </a>
              )}
              {f.phone && (
                <a href={f.phone.href} className="inline-flex min-h-12 items-center rounded-full border border-bk-surface/30 px-6 font-bk-body text-[15px] font-medium">
                  <bdi className="tabular-nums">{f.phone.text}</bdi>
                </a>
              )}
            </div>
            <FactLines facts={f} className="mt-6 font-bk-body text-sm leading-relaxed text-bk-surface/70" linkClassName="rounded-full border border-bk-surface/25" />
            <Newsletter props={props} ctx={ctx} />
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-3">
            {f.columns.map((c) => (
              <nav key={c.heading} aria-label={c.heading} className={FOOT_COLUMN}>
                <p className="mb-1 font-bk-body text-[13px] text-bk-surface/55">{c.heading}</p>
                <ul>
                  {c.links.map((l) => (
                    <li key={l.href}>
                      <StoreLink href={l.href} className="inline-flex min-h-11 items-center font-bk-body text-[15px] font-medium underline-offset-4 hover:underline">
                        {l.label}
                      </StoreLink>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-6 font-bk-body text-[13px] text-bk-surface/60 lg:px-12">
          <span>{f.rights}</span>
          {f.cod && <span>{t2String("cod", locale)}</span>}
        </div>
        {/* The name fills the width whatever its length. */}
        <div className={cn("mx-5 mt-2", TITLE_BOX)}>
          <p translate="no" aria-hidden="true" className="select-none whitespace-nowrap pb-[0.12em] text-center font-bk-display text-[8vw] font-bold leading-[1.4] text-bk-primary-on-ink" style={oneLine(f.name, "21cqw")}>
            {f.name}
          </p>
        </div>
      </div>
    </footer>
  );
}
