"use client";

import { useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPieces } from "../../../helpers/format";
import { MaterialIcon, WhatsAppIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { FillPhoto, LookPrice, ScenePhoto, type SlimProduct } from "../../t3/shared";
import { Name } from "../name";
import { say } from "../say";
import { TAKKA, titleLeading, titleType } from "../title";
import type { Model } from "./models";
import { TONE_CSS } from "./tones";

export interface PhoneApp extends Model {
  /** How many covers fit it. */
  count: number;
  /** The first of them, by their place in the list of covers. */
  covers: number[];
}

/** What the phone's screen shows of a cover. */
export type Fitting = Pick<SlimProduct, "id" | "href" | "name" | "price" | "image">;

/** The photo is placed by its phone: `--w` is the photo's width, and the
 *  screen is these parts of it. The tall photo is for phones, the wide one
 *  for computers, where a left-to-right page sees it in a mirror. */
const CSS = `${TONE_CSS}
.match{--w:min(229vw,66rem);height:calc(var(--w)*.86)}
.match-photo{width:var(--w);aspect-ratio:1811/1924;left:calc(50% - var(--w)*.513);top:0}
.match-screen{left:38.15%;top:16.35%;width:26.3%;height:56.9%;border-radius:calc(var(--w)*.0285)/calc(var(--w)*.0285);container-type:inline-size}
.match-app{animation:match-open 420ms cubic-bezier(.2,.9,.25,1) backwards;transform-origin:var(--from)}
.match-home{transition:scale 420ms cubic-bezier(.2,.9,.25,1),opacity 260ms ease}
@keyframes match-open{from{opacity:0;scale:.24;border-radius:22cqw}40%{opacity:1}}
@media (min-width:1024px){
.match{--w:max(118vw,1500px);height:min(calc(var(--w)*.485),max(44rem,96svh))}
.match-photo{aspect-ratio:2000/1125;left:0;top:calc(var(--w)*-.012)}
.match-photo[data-turned]{left:auto;right:0}
.match-photo[data-turned] .match-shot{scale:-1 1}
.match-screen{left:23.45%;top:8.7%;width:15.3%;height:62%;border-radius:calc(var(--w)*.0165)/calc(var(--w)*.0165)}
.match-photo[data-turned] .match-screen{left:auto;right:23.45%}
}
@media (prefers-reduced-motion:reduce){.match-app{animation:none}.match-home{transition:none}}
`;

export function PhoneMatchClient({
  heading,
  body,
  apps,
  covers,
  other,
  whatsapp,
  locale,
}: {
  heading: string;
  body: string;
  apps: PhoneApp[];
  covers: Fitting[];
  other: string;
  whatsapp: string;
  locale: LocaleCode;
}) {
  const [tapped, setTapped] = useState<{ name: string; from: string } | null>(null);
  const app = apps.find(({ name }) => name === tapped?.name);
  const rtl = readsRtl(locale);
  const ask = (name: string) =>
    whatsapp
      ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(name ? say(locale, `مرحبا، عدكم كفر يركب على ${name}؟`, `Hi, do you have a cover for ${name}?`, `سڵاو، کەڤەرتان هەیە بۆ ${name}؟`) : say(locale, "مرحبا، موبايلي مو بالقائمة. نوعه: ", "Hi, my phone is not on your list. It is: ", "سڵاو، مۆبایلەکەم لە لیستەکەدا نییە. جۆرەکەی: "))}`
      : "";
  const title = app?.name ?? heading;
  const count = app?.count ?? 0;
  const line = !app ? body : count > 0 ? say(locale, `${formatPieces(count, locale)} تركب عليه`, `${formatPieces(count, locale)} for it`, `${formatPieces(count, locale)} لێی دێت`) : "";

  return (
    <section data-phone-match="" className="relative overflow-hidden bg-bk-surface text-[var(--tk-ink,var(--bk-ink))]">
      <style href="bk-phone-match" precedence="bk-sections">{CSS}</style>
      <div className="match relative">
        <div data-turned={rtl ? undefined : ""} className="match-photo absolute">
          <div aria-hidden="true" className="match-shot tk-lit absolute inset-0">
            <ScenePhoto src="/example-products/looks/t8_takka/hand.webp" wide="/example-products/looks/t8_takka/hand-wide.webp" />
          </div>
          <div className="match-screen absolute overflow-hidden bg-[linear-gradient(165deg,var(--tk-light,#ff9dc0),var(--bk-surface-alt)_70%)]">
            <Home apps={apps} other={other} ask={ask("")} away={app !== undefined} onOpen={(name, from) => setTapped({ name, from })} locale={locale} />
            {app && tapped && <AppPage app={app} covers={app.covers.map((i) => covers[i])} from={tapped.from} ask={ask(app.name)} onClose={() => setTapped(null)} locale={locale} />}
          </div>
        </div>
        <div
          aria-live="polite"
          className={cn("pointer-events-none absolute inset-x-0 top-0 flex h-[calc(var(--w)*.155)] flex-col justify-center px-5 text-center lg:inset-y-0 lg:h-auto lg:w-1/2", rtl ? "lg:left-auto lg:pr-[max(3rem,calc(50%-43rem))] lg:text-right" : "lg:right-auto lg:pl-[max(3rem,calc(50%-43rem))] lg:text-left")}
        >
          <h2
            key={title}
            className={cn("text-balance font-bk-display text-[length:clamp(2rem,var(--phone),4.2rem)] font-extrabold leading-[var(--leading)] lg:max-w-[min(36vw,38rem)] lg:text-[length:var(--wide)]", rtl && "lg:ml-auto")}
            style={{ "--leading": titleLeading(title, 1.15), "--phone": titleType(title, { wide: "88vw", high: "(var(--w)*.155 - 2.75rem)", leading: 1.15 }, TAKKA), "--wide": titleType(title, { wide: "min(36vw,38rem)", high: "min(20rem,44svh)", leading: 1.15 }, TAKKA) } as CSSProperties}
          >
            {title}
          </h2>
          {line && <p className="mt-1 text-lg font-semibold lg:mt-5 lg:text-2xl">{line}</p>}
        </div>
      </div>
    </section>
  );
}

const TILE = "flex aspect-square w-full flex-col items-center justify-center rounded-[25%] font-bk-display font-extrabold leading-none";
/** Each maker's apps in one of the room's own colours. */
const TILE_OF: Record<string, string> = {
  iPhone: "bg-[var(--tk-ink,#3d0620)] text-[var(--tk-light,#ff9dc0)]",
  Galaxy: "bg-[#fff5f9] text-[var(--tk-ink,#3d0620)]",
};
const tileOf = (maker: string) => TILE_OF[maker] ?? "bg-[var(--tk-deep,#c9376f)] text-[#fff5f9]";

function Home({ apps, other, ask, away, onOpen, locale }: { apps: PhoneApp[]; other: string; ask: string; away: boolean; onOpen: (name: string, from: string) => void; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  return (
    <div inert={away} className={cn("match-home absolute inset-0 flex flex-col px-[7cqw] pb-[6cqw] pt-[15cqw]", away && "scale-90 opacity-0")}>
      <span aria-hidden="true" className="absolute left-1/2 top-[5cqw] h-[6.5cqw] w-[25cqw] -translate-x-1/2 rounded-full bg-[var(--tk-ink,#3d0620)]" />
      <ul className={cn("grid grid-cols-3 gap-x-[5.5cqw] gap-y-[4.2cqw]", rtl && "[direction:rtl]")}>
        {apps.map((app) => (
          <li key={app.name} className="[direction:ltr]">
            <button
              type="button"
              aria-label={app.name}
              className={cn("block w-full", PRESSABLE)}
              onClick={(e) => {
                const screen = e.currentTarget.closest(".match-screen")?.getBoundingClientRect();
                const icon = e.currentTarget.getBoundingClientRect();
                onOpen(app.name, screen ? `${(((icon.left + icon.width / 2 - screen.left) / screen.width) * 100).toFixed(1)}% ${(((icon.top + icon.width / 2 - screen.top) / screen.height) * 100).toFixed(1)}%` : "50% 50%");
              }}
            >
              <span className={cn(TILE, tileOf(app.maker))}>
                <span className={app.number.length > 2 ? "text-[9.4cqw]" : "text-[12.5cqw]"}>{app.number}</span>
                {app.kind && <span className="mt-[.6cqw] max-w-full truncate px-[1cqw] font-bk-body text-[4.4cqw] font-bold">{app.kind}</span>}
              </span>
              <span className="mt-[1.4cqw] block truncate text-center text-[4.9cqw] font-semibold leading-tight">{app.maker}</span>
            </button>
          </li>
        ))}
      </ul>
      {ask && (
        <a href={ask} target="_blank" rel="noopener noreferrer" className={cn("mt-auto flex min-h-[19cqw] items-center gap-[4cqw] rounded-[9cqw] bg-[#fff5f9]/45 px-[3.4cqw] text-[6.4cqw] font-bold", rtl && "flex-row-reverse", PRESSABLE)}>
          <span className="flex h-[13cqw] w-[13cqw] shrink-0 items-center justify-center rounded-[4cqw] bg-[var(--tk-ink,#3d0620)] text-[var(--tk-light,#ff9dc0)]">
            <WhatsAppIcon className="h-[7.6cqw] w-[7.6cqw]" />
          </span>
          {other}
        </a>
      )}
    </div>
  );
}

const WAY_ON = cn("flex min-h-12 items-center gap-2 rounded-full bg-bk-primary px-5 text-[6cqw] font-bold text-bk-on-primary", PRESSABLE);

function AppPage({ app, covers, from, ask, onClose, locale }: { app: PhoneApp; covers: Fitting[]; from: string; ask: string; onClose: () => void; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const all = say(locale, "شوف كل شي عدنا", "See everything", "هەمووی ببینە");
  return (
    <div className="match-app absolute inset-0 flex flex-col overflow-hidden bg-bk-surface-alt" style={{ "--from": from } as CSSProperties}>
      <div className={cn("flex min-h-[21cqw] items-center gap-[1cqw] px-[3cqw] pt-[3cqw]", rtl && "flex-row-reverse")}>
        <button type="button" onClick={onClose} aria-label={say(locale, "ارجع", "Back", "بگەڕێوە")} className="flex h-11 w-11 shrink-0 items-center justify-center">
          <MaterialIcon name={rtl ? "arrow_forward" : "arrow_back"} className="text-2xl" />
        </button>
        <span className="min-w-0 truncate text-[7cqw] font-bold [direction:ltr]">{app.name}</span>
      </div>
      {covers.length > 0 ? (
        <ul className={cn("hide-scrollbar grid flex-1 grid-cols-2 content-start gap-x-[3.5cqw] gap-y-[5cqw] overflow-y-auto px-[5cqw] pb-[8cqw]", rtl && "[direction:rtl]")}>
          {covers.map((p) => (
            <li key={p.id} className="[direction:ltr]">
              <StoreLink href={p.href} className={cn("block", rtl ? "text-right" : "text-left", PRESSABLE)}>
                <span className="relative block aspect-[4/5] overflow-hidden rounded-[7cqw] bg-bk-surface">
                  {p.image && <FillPhoto src={p.image} sizes="180px" />}
                </span>
                <Name locale={locale} className="mt-[2cqw] [--lines:2] text-[5.6cqw] font-semibold leading-tight">{p.name}</Name>
                <LookPrice product={{ price: p.price, compare_at_price: null }} locale={locale} className="font-bk-display text-[7.6cqw] font-extrabold leading-tight" />
              </StoreLink>
            </li>
          ))}
          {app.count > covers.length && (
            <li className="col-span-2 flex justify-center">
              <StoreLink href="/products" className={WAY_ON}>{all}</StoreLink>
            </li>
          )}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-[6cqw] px-[8cqw] pb-[16cqw] text-center">
          <p className="text-balance font-bk-display text-[10cqw] font-extrabold leading-[1.25]">{say(locale, "ما لكينا كفره هنا", "We found no cover for it here", "لێرە کەڤەرمان بۆی نەدۆزییەوە")}</p>
          {ask ? (
            <a href={ask} target="_blank" rel="noopener noreferrer" className={WAY_ON}>
              <WhatsAppIcon className="h-5 w-5" />
              {say(locale, "اسألنا عنه", "Ask us about it", "لێمان بپرسە")}
            </a>
          ) : (
            <StoreLink href="/products" className={WAY_ON}>{all}</StoreLink>
          )}
        </div>
      )}
    </div>
  );
}
