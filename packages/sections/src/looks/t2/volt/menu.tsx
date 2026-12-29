// Volt's menu is the phone's home screen, at night: every category is an app
// on it, the shop's own links are its dock. It opens the way a phone does when
// it is unlocked.

import type { CSSProperties } from "react";
import { nameWidth } from "../../../helpers/name-width";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { DrawerCategory } from "../../../site_header.drawer";
import { MenuPanel, type ShopBar } from "../chrome.client";
import { T2Icon, type T2IconName } from "../icons";
import { t2String } from "../kit";
import { AppTile } from "./app-tile";
import { Dunes } from "./dunes";

/** As many as the menu has room for (LookPack.menuCategories). */
const APPS = 8;
/** Labels are one size, small enough for the longest up to this many ems; a longer one takes a second line. */
const LONGEST_LABEL = 7;
/** The pages every shop has; any other link of the merchant's is a page. */
const DOCK: Readonly<Record<string, T2IconName>> = { "/": "home", "/products": "apps", "/track": "track" };

const TILE = "flex h-14 items-center justify-center rounded-[18px] transition-transform duration-bk-fast active:scale-95 motion-reduce:transition-none";

export function VoltMenu({ bar, categories }: { bar: ShopBar; categories: DrawerCategory[] }) {
  const { locale } = bar;
  const apps = categories.length > 0 ? categories.slice(0, APPS) : [{ href: "/products", label: t2String("all", locale), image: null }];
  const across = apps.length === 2 || apps.length === 4 ? 2 : 3;
  const rows = Math.ceil(apps.length / across);
  // Every app comes from its own side of the screen.
  const from = (i: number) => ({ "--x": (readsRtl(locale) ? 1 : -1) * ((across - 1) / 2 - (i % across)), "--y": Math.floor(i / across) - (rows - 1) / 2 }) as CSSProperties;
  const label = Math.min(LONGEST_LABEL, Math.max(...apps.map((a) => nameWidth(a.label))) * 1.12);
  return (
    <MenuPanel bar={bar} className="vh-menu isolate gap-1.5 p-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))]">
      <Dunes photo="tall" sizes="130vw" className="!fixed" />
      <div className="flex gap-1.5">
        <button type="button" onClick={bar.close} aria-label={t2String("close", locale)} className={cn(TILE, "vh-out w-14 shrink-0")}>
          <T2Icon name="close" />
        </button>
        <StoreLink href="/search" onClick={bar.close} className={cn(TILE, "vh-glass flex-1 justify-start gap-3 px-5 font-bk-body text-base")}>
          <T2Icon name="search" />
          {t2String("search", locale)}
        </StoreLink>
      </div>
      <ul className="vh-apps mx-auto mb-auto grid w-full gap-x-5 gap-y-6 px-4 pb-6 pt-7" style={{ "--cols": across, "--rows": rows, "--ems": label, "--rest": bar.locales.length > 1 ? "294px" : "222px" } as CSSProperties}>
        {apps.map((a, i) => (
          <li key={a.href} className="vh-app min-w-0 [container-type:inline-size]" style={from(i)}>
            <StoreLink href={a.href} onClick={bar.close} className="block text-center transition-transform duration-bk-fast active:scale-90 motion-reduce:transition-none">
              <AppTile src={a.image ?? null} name={a.label} sizes="(max-width:1024px) 40vw, 200px" />
              <span className="vh-label mt-2 line-clamp-2 text-balance font-bk-body text-[length:clamp(12px,calc(100cqi/var(--ems)),16px)] font-bold leading-[1.5]">{a.label}</span>
            </StoreLink>
          </li>
        ))}
      </ul>
      {bar.links.length > 0 && (
        <ul className="vh-dock vh-glass order-last grid rounded-[26px] p-1.5" style={{ "--n": Math.min(4, bar.links.length) } as CSSProperties}>
          {bar.links.map((l) => (
            <li key={l.href + l.label} className="min-w-0">
              <StoreLink href={l.href} onClick={bar.close} className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-[20px] px-1 py-2 text-center font-bk-body text-[13px] font-medium leading-[1.35]">
                <T2Icon name={DOCK[l.href] ?? "page"} className="h-[22px] w-[22px] shrink-0" />
                <span className="text-balance">{l.label}</span>
              </StoreLink>
            </li>
          ))}
        </ul>
      )}
    </MenuPanel>
  );
}
