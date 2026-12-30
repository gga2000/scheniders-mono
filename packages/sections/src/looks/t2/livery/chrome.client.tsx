"use client";

// Livery's header is a slim painted hood: the name beside two racing
// stripes, floating over the sky on the home page. The footer is the road,
// with its middle line moving under the shop's name.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, FootLine, FootLinks, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { flow, ONE_LINE_OF_LINKS, oneSize, t2String, TITLE_BOX, WHOLE_NAME, wholeName } from "../kit";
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

export function LiveryHeader({ props, ctx, categories, overHero }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  const bare = overHero && !bar.scrolled;
  const inCart = props.show_cart && bar.count > 0;
  const names = categories.slice(0, 8).map((c) => c.label);
  return (
    <header data-bare={bare || undefined} className={cn("relative text-bk-ink", !bar.jumped && "transition-colors duration-300 motion-reduce:transition-none", bare ? "bg-transparent" : "bg-bk-surface", flow(locale))}>
      <Paint look="livery" css={LIVERY_PARTS} />
      <style href="bk-t2-livery" precedence="bk-sections">
        {LIVERY_CSS}
      </style>
      <div className="mx-auto flex h-16 max-w-[96rem] items-center gap-3 px-4 lg:h-20 lg:gap-10 lg:px-10">
        <StoreLink href="/" className="flex min-w-0 items-center gap-3.5 lg:shrink-0">
          {bar.logo ? (
            <Image src={bar.logo} alt="" width={36} height={36} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-9 w-9 rounded-lg object-cover" />
          ) : (
            <Stripes className="h-7 lg:h-9" />
          )}
          <span translate="no" className={cn(WHOLE_NAME, "font-black [--one:27px] [--room:calc(100vw_-_166px)] [--th:50px] lg:[--one:36px] lg:[--room:26vw] lg:[--th:62px]")} style={wholeName(bar.name, (bar.logo ? 15 : 0) + (inCart ? 6 + 14 * String(bar.count).length : 0))}>
            {bar.name}
          </span>
        </StoreLink>
        <nav aria-label={t2String("menu", locale)} className={ONE_LINE_OF_LINKS}>
          {bar.links.map((l) => (
            <StoreLink key={l.href + l.label} href={l.href} className={LINK}>
              {l.label}
            </StoreLink>
          ))}
        </nav>
        {/* The last icon's own lines end where the page's words do. */}
        <div className={cn("-me-[15px] ms-auto flex shrink-0 items-center gap-1.5", inCart ? "lg:me-0" : "lg:-me-4")}>
          {props.show_search && (
            <StoreLink data-bar-search="" href="/search" aria-label={t2String("search", locale)} className={cn(ICON, "hidden lg:grid")}>
              <T2Icon name="search" className="h-6 w-6" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={bar.cartLabel} className={cn(ICON, inCart && "flex w-auto items-center gap-1.5 bg-bk-ink px-3 text-bk-surface")}>
              <T2Icon name="bag" className={inCart ? "h-[22px] w-[22px]" : "h-6 w-6"} />
              {inCart && <bdi className="font-bk-display text-[20px] font-black leading-none tabular-nums">{bar.count}</bdi>}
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
          <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={cn(ICON, "-me-[15px]")}>
            <T2Icon name="close" className="h-6 w-6" />
          </button>
        </div>
        {/* The names share one size, set by the longest; the arrow has its room beside them. */}
        <ul className={cn("flex-1 py-4 pe-14 ps-4", TITLE_BOX)}>
          {[...categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label })), { href: "/search", label: t2String("search", locale) }].map((l) => (
            <li key={l.href}>
              <StoreLink href={l.href} onClick={bar.close} className="-me-10 flex items-center justify-between py-2 font-bk-display text-[40px] font-black leading-[1.3]" style={oneSize(names, l.label, "40px", 28)}>
                {l.label}
                <T2Icon name={locale === "en" ? "forward" : "back"} className="h-7 w-7 shrink-0 opacity-60" />
              </StoreLink>
            </li>
          ))}
          <li className="-me-10 mt-6 flex flex-wrap gap-x-7">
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
      <div className="relative pb-7 pt-9 lg:py-14">
        <div className={cn("mx-4", TITLE_BOX)}>
          <p
            translate="no"
            className={cn(WHOLE_NAME, "text-center font-black [--lead:1.22] [--one:clamp(72px,24vw,250px)] [--room:100cqw] [--th:38cqw] lg:[--th:min(28cqw,320px)]")}
            style={wholeName(f.name)}
          >
            {f.name}
          </p>
        </div>
        <div aria-hidden="true" className="relative mt-3 h-2.5 lg:mt-6 lg:h-5">
          <span className="lv-dash lv-drive absolute inset-y-0 -left-24 right-0" />
        </div>
      </div>
      <div className="mx-auto max-w-[96rem] px-4 pb-7 lg:px-10 lg:pb-12">
        <div className="lg:flex lg:items-end lg:justify-between lg:gap-12">
          {f.tagline && <FootLine line={f.tagline} className="max-w-lg font-bk-display font-bold leading-[1.5] [--line:22px] lg:flex-1 lg:[--line:32px]" />}
          <p className="mt-5 flex flex-wrap gap-2 max-sm:[&>a]:flex-1 lg:mt-0 lg:gap-2.5">
            {f.whatsapp && (
              <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-between gap-3 whitespace-nowrap rounded-2xl bg-bk-surface px-3.5 font-bk-display text-[17px] font-extrabold text-bk-ink lg:min-h-16 lg:gap-8 lg:px-6 lg:text-[20px]">
                {t2String("whatsapp", locale)}
                <T2Icon name={locale === "en" ? "forward" : "back"} />
              </a>
            )}
            {f.phone && (
              <a href={f.phone.href} className="flex min-h-14 items-center justify-between gap-3 whitespace-nowrap rounded-2xl border-2 border-current px-3.5 font-bk-display text-[17px] font-extrabold tabular-nums [word-spacing:.12em] lg:min-h-16 lg:gap-8 lg:px-6 lg:text-[20px]">
                <bdi>{f.phone.text}</bdi>
                <T2Icon name="phone" />
              </a>
            )}
          </p>
        </div>
        <FootLinks facts={f} className="mt-7 lg:mt-12" headingClassName="font-bk-display text-[17px] font-extrabold lg:text-[18px]" linkClassName="underline-offset-4 hover:underline">
          <FactLines facts={f} className="font-bk-body text-sm leading-relaxed" linkClassName="rounded-xl border border-current" />
        </FootLinks>
        <Newsletter props={props} ctx={ctx} />
        <p className="mt-5 flex flex-wrap justify-between gap-2 font-bk-body text-[13px] lg:mt-10">
          <span>{f.rights}</span>
          {f.cod && <span>{t2String("cod", locale)}</span>}
        </p>
      </div>
    </footer>
  );
}
