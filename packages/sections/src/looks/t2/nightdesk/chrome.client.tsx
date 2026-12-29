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
import { FactLines, FootLine, FootLinks, MenuPanel, Newsletter, shopFacts, useShopBar } from "../chrome.client";
import { T2Icon } from "../icons";
import { flow, ONE_LINE_OF_LINKS, oneSize, t2String, TITLE_BOX, WHOLE_NAME, wholeName, worthCounting } from "../kit";
import { Paint } from "../paint";
import { NIGHT_CSS, NIGHT_PARTS } from "./css";

const WORD = "inline-flex min-h-12 items-center font-bk-body text-[16px] font-medium text-bk-ink";

export function NightHeader({ props, ctx, categories, overHero }: LookHeaderProps) {
  const bar = useShopBar(props, ctx);
  const { locale } = bar;
  const bare = overHero && !bar.scrolled;
  const counted = worthCounting(categories);
  const names = (categories.length > 0 ? categories.slice(0, 8) : bar.links).map((l) => l.label);
  return (
    <header data-bare={bare || undefined} className={cn("relative", !bar.jumped && "transition-colors duration-300 motion-reduce:transition-none", bare ? "bg-transparent" : "bg-bk-surface", flow(locale))}>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <style href="bk-t2-nightdesk" precedence="bk-sections">
        {NIGHT_CSS}
      </style>
      <div className="mx-auto grid h-16 max-w-[96rem] grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 lg:h-20 lg:px-10">
        <div className="flex min-w-0 items-center">
          <button ref={bar.toggleRef} type="button" onClick={bar.toggle} aria-expanded={bar.open} aria-controls={bar.sheetId} className={cn(WORD, "lg:hidden")}>
            {t2String("menu", locale)}
          </button>
          <nav aria-label={t2String("menu", locale)} className={ONE_LINE_OF_LINKS}>
            {bar.links.map((l) => (
              <StoreLink key={l.href + l.label} href={l.href} className={cn(WORD, "whitespace-nowrap transition-colors hover:text-bk-primary-text")}>
                {l.label}
              </StoreLink>
            ))}
          </nav>
        </div>
        <StoreLink href="/" className="flex min-w-0 items-center gap-2.5">
          {bar.logo && <Image src={bar.logo} alt="" width={30} height={30} unoptimized={!isOptimizableImageHost(bar.logo)} className="h-[30px] w-[30px] object-cover" />}
          <span translate="no" className={cn(WHOLE_NAME, "text-center font-bold text-bk-ink [--one:22px] [--room:calc(100vw_-_192px)] [--th:44px] lg:[--one:28px] lg:[--room:30vw] lg:[--th:57px]")} style={wholeName(bar.name, bar.logo ? 40 : 0)}>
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
              {bar.count > 0 && <bdi className="font-bk-display text-[19px] font-bold tabular-nums text-bk-primary-text">{bar.count}</bdi>}
            </StoreLink>
          )}
        </div>
      </div>
      <span aria-hidden="true" className={cn("nd-beam absolute inset-x-0 bottom-0 h-px", !bar.jumped && "transition-opacity duration-500 motion-reduce:transition-none", bare ? "opacity-0" : "opacity-60")} />
      <MenuPanel bar={bar} className="bg-bk-surface">
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <button type="button" onClick={bar.close} className={WORD}>
            {t2String("close", locale)}
          </button>
          <StoreLink href="/search" onClick={bar.close} className={cn(WORD, "gap-2")}>
            {t2String("search", locale)}
            <T2Icon name="search" className="h-[18px] w-[18px]" />
          </StoreLink>
        </div>
        <div className="flex flex-1 gap-6 px-4 py-6">
          <span aria-hidden="true" className="nd-beam w-[3px] shrink-0 rounded-full" />
          {/* The names share one size, set by the longest; a count hangs into the room kept beside them. */}
          <ul className={cn("flex-1 pe-10", TITLE_BOX)}>
            {[...categories.slice(0, 8).map((c) => ({ href: c.href, label: c.label, count: counted ? c.count : 0, big: true })), ...bar.links.map((l) => ({ ...l, count: 0, big: categories.length === 0 }))].map((l) => (
              <li key={l.href + l.label}>
                <StoreLink
                  href={l.href}
                  onClick={bar.close}
                  className={cn("-me-10 flex items-baseline gap-3 text-bk-ink", l.big ? "py-1.5 font-bk-display text-[40px] font-bold leading-[1.3]" : "min-h-12 pt-3 font-bk-body text-[17px]")}
                  style={l.big ? oneSize(names, l.label, "40px", 28) : undefined}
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
    <footer className={cn("relative mt-16 overflow-hidden bg-bk-primary text-bk-on-primary", flow(locale))}>
      <div className="relative mx-auto flex max-w-[96rem] gap-6 px-4 pb-7 pt-9 lg:gap-14 lg:px-10 lg:pb-16 lg:pt-14">
        <div className="min-w-0 flex-1">
          <div className={TITLE_BOX}>
            <p translate="no" className={cn(WHOLE_NAME, "font-bold [--lead:1.2] [--one:clamp(52px,17vw,180px)] [--room:100cqw] [--th:46cqw] lg:[--th:20cqw]")} style={wholeName(f.name)}>
              {f.name}
            </p>
          </div>
          {f.tagline && <FootLine line={f.tagline} className="mt-1 max-w-md font-bk-body leading-relaxed [--line:16px] lg:mt-2 lg:[--line:17px]" />}
          <p className="mt-3 flex flex-wrap gap-x-8 gap-y-1 lg:mt-6">
            {f.whatsapp && (
              <a href={f.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center border-b-2 border-current font-bk-display text-[24px] font-semibold">
                {t2String("whatsapp", locale)}
              </a>
            )}
            {f.phone && (
              <a href={f.phone.href} className="inline-flex min-h-12 items-center font-bk-display text-[24px] font-semibold tabular-nums">
                <bdi>{f.phone.text}</bdi>
              </a>
            )}
          </p>
          <FootLinks facts={f} className="mt-7 lg:mt-10" headingClassName="font-bk-display text-[16px] font-bold leading-[1.7]" linkClassName="underline-offset-4 hover:underline">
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
