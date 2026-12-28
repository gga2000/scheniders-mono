"use client";

// Workshop's header is a black steel bar with a tape measure along its
// lower edge: the tape pulls out as the page is read. The footer is the
// shop's roller shutter behind a line of warning stripes.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, FootLinks, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { BUTTON_ON_INK, flow, t2String, TITLE_BOX, WHOLE_NAME, wholeName } from "../kit";
import { Paint } from "../paint";
import { WORKSHOP_CSS, WORKSHOP_PARTS } from "./css";

const ICON = "relative grid h-12 w-12 place-items-center";
const LINK = "inline-flex min-h-12 items-center whitespace-nowrap font-bk-body text-[16px] font-bold transition-colors hover:text-bk-primary-on-ink";

/** The marks run on past any screen; the page's scroll pulls them in. */
function Tape({ english }: { english: boolean }) {
  return (
    <div aria-hidden="true" className="h-6 overflow-hidden bg-bk-ink">
      <div className="ws-tape ws-pull relative flex h-6 overflow-hidden" style={{ ["--rest" as string]: english ? "-72%" : "72%" }}>
        {Array.from({ length: 30 }, (_, i) => (
          <bdi key={i} className="w-[100px] shrink-0 pe-1.5 text-end font-bk-body text-[11px] font-bold leading-[14px] tabular-nums">
            {(i + 1) * 10}
          </bdi>
        ))}
        <span className="absolute inset-y-0 start-0 w-[5px] bg-bk-ink/70" />
      </div>
    </div>
  );
}

export function WorkshopHeader({ props, ctx, categories }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  return (
    <header className={cn("relative bg-bk-ink text-bk-surface", flow(locale))}>
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      <style href="bk-t2-workshop" precedence="bk-sections">
        {WORKSHOP_CSS}
      </style>
      <div className="mx-auto flex h-[60px] max-w-[96rem] items-center gap-1 px-2 lg:h-[76px] lg:gap-10 lg:px-10">
        <StoreLink href="/" className="flex min-w-0 items-center gap-3 ps-2 lg:ps-0">
          {bar.logo && <Image src={bar.logo} alt="" width={36} height={36} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-9 w-9 object-cover" />}
          <span translate="no" className={cn(WHOLE_NAME, "font-black text-bk-primary-on-ink [--one:22px] [--room:calc(100vw_-_172px)] [--th:44px] lg:[--one:30px] lg:[--room:26vw] lg:[--th:52px]")} style={wholeName(bar.name, bar.logo ? 48 : 0)}>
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
        <div className="ms-auto flex items-center">
          {props.show_search && (
            <StoreLink href="/search" aria-label={t2String("search", locale)} className={ICON}>
              <T2Icon name="search" className="h-6 w-6" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={t2String("cart", locale)} className={ICON}>
              <T2Icon name="bag" className="h-6 w-6" />
              {bar.count > 0 && (
                <bdi className={cn("absolute end-0 top-0.5 grid h-[22px] min-w-[22px] place-items-center px-1 font-bk-body text-[13px] font-bold tabular-nums", BUTTON_ON_INK)}>{bar.count}</bdi>
              )}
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
      <Tape english={locale === "en"} />
      <MenuPanel bar={bar} className="bg-bk-primary text-bk-on-primary">
        <div className="flex h-[60px] shrink-0 items-center justify-between bg-bk-ink px-4 text-bk-primary-on-ink">
          <span translate="no" className={cn(WHOLE_NAME, "font-black [--one:22px] [--room:calc(100vw_-_80px)] [--th:44px]")} style={wholeName(bar.name)}>
            {bar.name}
          </span>
          <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={cn(ICON, "-me-2")}>
            <T2Icon name="close" className="h-6 w-6" />
          </button>
        </div>
        <ul className="flex-1 px-4 py-3">
          {[...categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label, count: c.count })), ...bar.links.map((l) => ({ ...l, count: 0 }))].map((l) => (
            <li key={l.href + l.label} className="border-b-2 border-current">
              <StoreLink href={l.href} onClick={bar.close} className="flex min-h-16 items-center justify-between gap-3 font-bk-display text-[24px] font-black leading-[1.7]">
                {l.label}
                {l.count > 0 && <bdi className="font-bk-body text-[16px] font-bold tabular-nums">{l.count}</bdi>}
              </StoreLink>
            </li>
          ))}
        </ul>
      </MenuPanel>
    </header>
  );
}

export function WorkshopFooter({ props, ctx }: LookFooterProps) {
  const f = shopFacts(props, ctx);
  const { locale } = f;
  return (
    <footer className={cn("mt-16 text-bk-surface", flow(locale))}>
      <div className="ws-hazard h-6 lg:h-12" aria-hidden="true" />
      {/* The ink starts under the stripes, not behind them: there it drew a hair-thin line above them on some screens. */}
      <div className="relative -mt-px bg-bk-ink">
        <div
          className="px-4 pb-7 pt-6 text-center lg:py-16"
          style={{ backgroundImage: "repeating-linear-gradient(180deg, color-mix(in srgb, var(--bk-surface) 11%, transparent) 0 2px, transparent 2px 34px)" }}
        >
          <div className={TITLE_BOX}>
            <p translate="no" className={cn(WHOLE_NAME, "mx-auto font-black text-bk-primary-on-ink [--lead:1.55] [--one:clamp(44px,14vw,170px)] [--room:100cqw] [--th:52cqw] lg:[--th:23cqw]")} style={wholeName(f.name)}>
              {f.name}
            </p>
          </div>
          {f.tagline && (
            <p data-i18n-field="tagline_i18n" className="mx-auto max-w-lg text-balance font-bk-body text-[16px] font-medium leading-relaxed lg:text-[22px]">
              {f.tagline}
            </p>
          )}
        </div>
        <div className="mx-auto max-w-[96rem] px-4 pb-7 lg:px-10 lg:pb-10">
          <p className="flex flex-wrap gap-2 [&>a]:flex-1">
            {f.whatsapp && (
              <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className={cn("flex min-h-14 items-center justify-between gap-3 whitespace-nowrap px-4 font-bk-display text-[17px] font-black lg:min-h-16 lg:px-5 lg:text-[19px]", BUTTON_ON_INK)}>
                {t2String("whatsapp", locale)}
                <T2Icon name={locale === "en" ? "forward" : "back"} />
              </a>
            )}
            {f.phone && (
              <a href={f.phone.href} className="flex min-h-14 items-center justify-between gap-3 whitespace-nowrap border-2 border-current px-4 font-bk-display text-[17px] font-black lg:min-h-16 lg:px-5 lg:text-[19px]">
                <bdi>{f.phone.text}</bdi>
                <T2Icon name="phone" />
              </a>
            )}
          </p>
          <FootLinks facts={f} className="mt-6 lg:mt-10" headingClassName="font-bk-display text-[16px] font-extrabold leading-[1.8] text-bk-primary-on-ink" linkClassName="hover:text-bk-primary-on-ink">
            <FactLines facts={f} className="font-bk-body text-sm leading-relaxed" linkClassName="border border-current" />
          </FootLinks>
          <Newsletter props={props} ctx={ctx} />
          <p className="mt-5 flex flex-wrap justify-between gap-2 font-bk-body text-[13px] lg:mt-10">
            <span>{f.rights}</span>
            {f.cod && <span>{t2String("cod", locale)}</span>}
          </p>
        </div>
      </div>
    </footer>
  );
}
