"use client";

// Workshop's header is a black steel bar with a tape measure along its
// lower edge: the page's scroll pulls it on, and its numbers run past. The
// footer is the same black under a line of warning stripes.

import Image from "next/image";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FactLines, FootLine, FootLinks, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { BUTTON_ON_INK, flow, ONE_LINE_OF_LINKS, t2String, TITLE_BOX, WHOLE_NAME, wholeName, worthCounting } from "../kit";
import { Paint } from "../paint";
import { WORKSHOP_CSS, WORKSHOP_PARTS } from "./css";

const ICON = "relative grid h-12 w-12 place-items-center";
const LINK = "inline-flex min-h-12 items-center whitespace-nowrap font-bk-body text-[16px] font-bold transition-colors hover:text-bk-primary-on-ink";

/** Tens on the tape, 100px each: enough for the widest screen and the way it is pulled (--run in css.ts). */
const TENS = 36;

/** Each number stands at its own line, on the side the tape was measured from; the hundreds are boxed. */
function Tape({ rtl }: { rtl: boolean }) {
  return (
    <div aria-hidden="true" className="h-6 overflow-hidden bg-bk-ink">
      <div className={cn("ws-tape relative flex h-6 w-[3600px]", rtl ? "[--to:270deg] [--way:1]" : "[--to:90deg] [--way:-1]")}>
        {Array.from({ length: TENS }, (_, i) => (i + 1) * 10).map((n) => (
          <span key={n} className="flex w-[100px] shrink-0 items-start justify-end pe-[5px] pt-px font-bk-body text-[12px] font-bold leading-[14px]">
            {n % 100 === 0 ? <b className="px-1">{n}</b> : n}
          </span>
        ))}
        <span className="ws-lip absolute inset-y-0 start-0 w-2.5" />
      </div>
    </div>
  );
}

export function WorkshopHeader({ props, ctx, categories }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  const counted = worthCounting(categories);
  return (
    <header className={cn("relative bg-bk-ink text-bk-surface", flow(locale))}>
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      <style href="bk-t2-workshop" precedence="bk-sections">
        {WORKSHOP_CSS}
      </style>
      <div className="mx-auto flex h-[60px] max-w-[96rem] items-center gap-1 px-2 lg:h-[76px] lg:gap-10 lg:px-10">
        <StoreLink href="/" className="flex min-w-0 items-center gap-3 ps-2 lg:shrink-0 lg:ps-0">
          {bar.logo && <Image src={bar.logo} alt="" width={36} height={36} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-9 w-9 object-cover" />}
          <span translate="no" className={cn(WHOLE_NAME, "font-black text-bk-primary-on-ink [--one:22px] [--room:calc(100vw_-_165px)] [--th:44px] lg:[--one:30px] lg:[--room:26vw] lg:[--th:52px]")} style={wholeName(bar.name, bar.logo ? 48 : 0)}>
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
        <div className="-me-[7px] ms-auto flex items-center lg:-me-4">
          {props.show_search && (
            <StoreLink href="/search" aria-label={t2String("search", locale)} className={ICON}>
              <T2Icon name="search" className="h-6 w-6" />
            </StoreLink>
          )}
          {props.show_cart && (
            <StoreLink href="/cart" aria-label={bar.cartLabel} className={ICON}>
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
      <Tape rtl={readsRtl(locale)} />
      <MenuPanel bar={bar} className="bg-bk-primary text-bk-on-primary">
        <div className="flex h-[60px] shrink-0 items-center justify-between bg-bk-ink px-4 text-bk-primary-on-ink">
          <span translate="no" className={cn(WHOLE_NAME, "font-black [--one:22px] [--room:calc(100vw_-_80px)] [--th:44px]")} style={wholeName(bar.name)}>
            {bar.name}
          </span>
          <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={cn(ICON, "-me-[15px]")}>
            <T2Icon name="close" className="h-6 w-6" />
          </button>
        </div>
        <ul className="flex-1 pb-3">
          {[...categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label, count: counted ? c.count : 0 })), ...bar.links.map((l) => ({ ...l, count: 0 }))].map((l) => (
            <li key={l.href + l.label} className="ws-ten relative border-b-[3px] border-current">
              <StoreLink href={l.href} onClick={bar.close} className="flex min-h-16 items-center justify-between gap-3 pe-10 ps-4 font-bk-display text-[24px] font-black leading-[1.7]">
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
        <div className="px-4 pb-7 pt-6 text-center lg:py-16">
          <div className={TITLE_BOX}>
            <p translate="no" className={cn(WHOLE_NAME, "mx-auto font-black text-bk-primary-on-ink [--lead:1.55] [--one:clamp(44px,14vw,170px)] [--room:100cqw] [--th:52cqw] lg:[--th:23cqw]")} style={wholeName(f.name)}>
              {f.name}
            </p>
          </div>
          {f.tagline && <FootLine line={f.tagline} className="mx-auto max-w-lg font-bk-body font-medium leading-relaxed [--line:16px] lg:[--line:22px]" />}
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
              <a href={f.phone.href} className="flex min-h-14 items-center justify-between gap-3 whitespace-nowrap bg-bk-surface/10 px-4 font-bk-display text-[17px] font-black [word-spacing:.18em] lg:min-h-16 lg:px-5 lg:text-[19px]">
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
