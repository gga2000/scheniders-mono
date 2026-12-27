"use client";

// Livery's header is a slim painted hood: the name beside two racing
// stripes, floating over the sky on the home page. The footer is the road,
// with its middle line moving under the shop's name.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, FOOT_COLUMN, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { flow, nameFit, oneLine, t2String, TITLE_BOX, wholeWords } from "../kit";
import { Paint } from "../paint";
import { LIVERY_CSS, LIVERY_PARTS } from "./css";

const ICON = "relative grid h-12 w-12 place-items-center rounded-2xl";
const LINK = "inline-flex min-h-12 items-center whitespace-nowrap font-bk-body text-[16px] font-bold transition-opacity hover:opacity-60";

function Stripes({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex -skew-x-[22deg] gap-[5px]", className)}>
      <span className="w-2 bg-bk-secondary" />
      <span className="w-2 bg-bk-secondary" />
    </span>
  );
}

export function LiveryHeader({ props, ctx, categories }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  const bare = bar.isHome && !bar.scrolled;
  return (
    <header className={cn("relative text-bk-ink transition-colors duration-300 motion-reduce:transition-none", bare ? "bg-transparent" : "bg-bk-surface", flow(locale))}>
      <Paint look="livery" css={LIVERY_PARTS} />
      <style href="bk-t2-livery" precedence="bk-sections">
        {LIVERY_CSS}
      </style>
      <div className="mx-auto flex h-16 max-w-[96rem] items-center gap-3 px-4 lg:h-20 lg:gap-10 lg:px-10">
        <StoreLink href="/" className="flex min-w-0 items-center gap-3.5">
          {bar.logo ? (
            <Image src={bar.logo} alt="" width={36} height={36} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-9 w-9 rounded-lg object-cover" />
          ) : (
            <Stripes className="h-7 lg:h-9" />
          )}
          <span translate="no" className={cn("font-bk-display font-black leading-[1.3]", nameFit(bar.name, "text-[27px] lg:text-[36px]", "text-[17px] lg:text-[24px]"))}>
            {bar.name}
          </span>
        </StoreLink>
        <nav aria-label={t2String("menu", locale)} className="hidden gap-8 lg:flex">
          {bar.links.map((l) => (
            <StoreLink key={l.href + l.label} href={l.href} className={LINK}>
              {l.label}
            </StoreLink>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1.5">
          {props.show_search && (
            <StoreLink href="/search" aria-label={t2String("search", locale)} className={cn(ICON, "hidden lg:grid")}>
              <T2Icon name="search" className="h-6 w-6" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={t2String("cart", locale)} className={cn(ICON, bar.count > 0 && "bg-bk-ink text-bk-surface")}>
              {bar.count > 0 ? <bdi className="font-bk-display text-[20px] font-black tabular-nums">{bar.count}</bdi> : <T2Icon name="bag" className="h-6 w-6" />}
            </StoreLink>
          )}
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
        </div>
      </div>
      <MenuPanel bar={bar} className="bg-bk-primary text-bk-on-primary">
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <Stripes className="h-7" />
          <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={ICON}>
            <T2Icon name="close" className="h-6 w-6" />
          </button>
        </div>
        <ul className="flex-1 px-5 py-4">
          {[...categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label })), { href: "/search", label: t2String("search", locale) }].map((l) => (
            <li key={l.href}>
              <StoreLink href={l.href} onClick={bar.close} className="flex items-center justify-between py-2 font-bk-display text-[40px] font-black leading-[1.3]">
                {l.label}
                <T2Icon name={locale === "en" ? "forward" : "back"} className="h-7 w-7 opacity-60" />
              </StoreLink>
            </li>
          ))}
          <li className="mt-6 flex flex-wrap gap-x-7">
            {bar.links.map((l) => (
              <StoreLink key={l.href + l.label} href={l.href} onClick={bar.close} className={LINK}>
                {l.label}
              </StoreLink>
            ))}
          </li>
        </ul>
      </MenuPanel>
    </header>
  );
}

export function LiveryFooter({ props, ctx }: LookFooterProps) {
  const f = shopFacts(props, ctx);
  const { locale } = f;
  return (
    <footer className={cn("mt-20 overflow-hidden bg-bk-ink text-bk-surface", flow(locale))}>
      <div className="relative py-12 lg:py-16">
        <div className={cn("mx-4", TITLE_BOX)}>
          <p
            translate="no"
            className="text-center font-bk-display text-[10vw] font-black leading-[1.15]"
            style={f.name.length > 14 ? wholeWords(f.name, "clamp(38px,13.5vw,153px)") : oneLine(f.name, "clamp(84px,30vw,340px)")}
          >
            {f.name}
          </p>
        </div>
        <div aria-hidden="true" className="relative mt-6 h-3 lg:h-5">
          <span className="lv-dash lv-drive absolute inset-y-0 -left-24 right-0" />
        </div>
      </div>
      <div className="mx-auto max-w-[96rem] px-5 pb-12 lg:px-10">
        {f.tagline && (
          <p data-i18n-field="tagline_i18n" className="max-w-lg text-balance font-bk-display text-[24px] font-bold leading-[1.5] lg:text-[32px]">
            {f.tagline}
          </p>
        )}
        <p className="mt-6 grid gap-2.5 sm:flex">
          {f.whatsapp && (
            <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className="flex min-h-16 items-center justify-between gap-8 rounded-2xl bg-bk-surface px-6 font-bk-display text-[20px] font-extrabold text-bk-ink">
              {t2String("whatsapp", locale)}
              <T2Icon name={locale === "en" ? "forward" : "back"} />
            </a>
          )}
          {f.phone && (
            <a href={f.phone.href} className="flex min-h-16 items-center justify-between gap-8 rounded-2xl border-2 border-current px-6 font-bk-display text-[20px] font-extrabold tabular-nums">
              <bdi>{f.phone.text}</bdi>
              <T2Icon name="phone" />
            </a>
          )}
        </p>
        <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-9 lg:grid-cols-4">
          {f.columns.map((c) => (
            <nav key={c.heading} aria-label={c.heading} className={FOOT_COLUMN}>
              <p className="font-bk-display text-[18px] font-extrabold">{c.heading}</p>
              {c.links.map((l) => (
                <StoreLink key={l.href} href={l.href} className="flex min-h-11 items-center font-bk-body text-[15px] hover:underline">
                  {l.label}
                </StoreLink>
              ))}
            </nav>
          ))}
          <FactLines facts={f} className="font-bk-body text-sm leading-relaxed" linkClassName="rounded-xl border border-current" />
        </div>
        <Newsletter props={props} ctx={ctx} />
        <p className="mt-10 flex flex-wrap justify-between gap-2 font-bk-body text-[13px]">
          <span>{f.rights}</span>
          {f.cod && <span>{t2String("cod", locale)}</span>}
        </p>
      </div>
    </footer>
  );
}
