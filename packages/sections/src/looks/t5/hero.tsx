// The frame every t5 opening shares. It fills the first screen under the
// header; the title sits at the top and the button at the bottom of a phone,
// and both stand on the left half of a computer. Sizes inside are in cqw and
// cqh, so a short laptop window gets a smaller scene, not a cut one.
// Drags go through the words to the scene; in the store editor a tap on the
// title is for typing, so there it stops at the title. Server-safe.

import type { ReactNode } from "react";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import { titleProps } from "../t4/shell/title";
import { titleSize } from "../t4/shell/title-size";
import { Scene } from "./scene";

/** A title of the merchant's own takes no more room than two full lines of
 *  ours, so it never runs into the scene below it. */
const LINES = 2.8;

/** What stands over the header takes its height from the opening, so the button
 *  stays on the first screen: the shop's own line, a line with a clock, or the
 *  strip over a shop that is only being looked at. */
const OVER_CSS = `
[data-store-root]:has(>[data-section-type=announcement_bar]>*){--line-over:37px}
[data-store-root]:has(>[data-section-type=countdown_announcement]>*){--line-over:56px}
body:has([data-look-strip]){--strip-over:52px}
`;

const HERO_CSS = `${OVER_CSS}
.bk-h5{--over:calc(var(--line-over,0px) + var(--strip-over,0px));--foot:22px;position:relative;overflow:hidden;height:clamp(500px,calc(100svh - 60px - var(--over)),860px);container-type:size;background:var(--ground);color:var(--ink);font-family:var(--bk-font-body);-webkit-tap-highlight-color:transparent}
.bk-h5 img{user-select:none;-webkit-user-drag:none;max-width:none}
.bk-h5 :focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.bk-h5-melt{position:absolute;left:0;right:0;top:var(--cut,0px);height:min(110px,18cqh);background:linear-gradient(var(--ground),transparent);pointer-events:none}
.bk-h5-ui{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:min(6cqw,4cqh) 20px var(--foot);pointer-events:none}
[data-preview] .bk-h5-title{pointer-events:auto}
.bk-h5-title{position:relative;z-index:var(--title-z,3);margin:0;font-family:var(--bk-font-display);font-weight:var(--weight,800);font-size:${titleSize("var(--size)", "(100cqw - 40px)", LINES)};line-height:var(--line,1.14);text-wrap:balance;overflow-wrap:anywhere}
.bk-h5-say{display:grid}
.bk-h5-say>span{grid-area:1/1;transition:opacity .35s,transform .5s cubic-bezier(.2,.7,.2,1)}
.bk-h5-say>span:last-child,.bk-h5-say[data-done]>span:first-child{opacity:0;transform:translateY(.16em)}
.bk-h5-say[data-done]>span:last-child{opacity:1;transform:none}
.bk-h5-say>[aria-hidden=true]{pointer-events:none}
.bk-h5-foot{position:relative;z-index:4;width:100%;display:grid;gap:14px;justify-items:center}
.bk-h5-cta{pointer-events:auto;width:100%;min-height:56px;padding:8px 28px;border:0;border-radius:var(--round,28px);background:var(--cta);color:var(--cta-ink);display:grid;place-items:center;font:inherit;font-weight:700;font-size:18px;line-height:1.3;text-align:center;cursor:pointer;transition:scale .15s}
.bk-h5-cta:active{scale:.985}
.bk-h5-row{width:100%;display:flex;gap:10px}
.bk-h5-row>.bk-h5-cta{flex:1;min-width:0}
.bk-h5-hint{display:inline-flex;align-items:center;gap:9px;margin:0;padding:7px 15px;border-radius:99px;background:var(--hint,rgb(0 0 0/.5));color:#fff;font-size:14px;font-weight:700;line-height:1.5;transition:opacity .4s}
.bk-h5-hint svg{width:30px;height:14px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.bk-h5[data-played] .bk-h5-hint{opacity:0}
.bk-h5-own{position:relative;flex:1;min-height:0;align-self:stretch;margin:min(5cqw,3cqh) -20px 18px;overflow:hidden}
@media (max-width:759px){[data-store-root]:has([data-cart-bar]) .bk-h5{--foot:calc(5.25rem + env(safe-area-inset-bottom,0px))}}
@media (min-width:760px){
.bk-h5{height:clamp(440px,min(calc(100svh - 64px - var(--over)),60vw),1000px)}
.bk-h5-ui{inset:0 auto 0 5cqw;width:43cqw;justify-content:center;gap:min(3cqw,5cqh);padding:0}
.bk-h5-title{font-size:${titleSize("var(--size-wide)", "43cqw", LINES)}}
.bk-h5-foot{width:auto;justify-items:start}
.bk-h5-row{width:auto;order:-1}
.bk-h5-cta{width:auto;min-width:220px;order:-1}
.bk-h5-row>.bk-h5-cta{order:0}
.bk-h5-own{position:absolute;left:46cqw;top:0;width:49cqw;height:100%;margin:0}
}
@media (prefers-reduced-motion:reduce){.bk-h5-cta,.bk-h5-say>span{transition:none}}
`;

export function HeroStyle() {
  return (
    <style href="bk-t5-hero" precedence="bk-sections">
      {HERO_CSS}
    </style>
  );
}

/** Arabic and Kurdish words lay themselves out from the right; the page
 *  itself stays left to right. */
export const wayOf = (rtl: boolean) => (rtl ? "[direction:rtl]" : "[direction:ltr]");

export interface HeroWordsProps {
  /** Words that are more than one text carry the marks of their own fields. */
  heading: ReactNode;
  cta: string;
  href: string;
  rtl: boolean;
  /** Lines above the button: a hint, a price. */
  children?: ReactNode;
  /** Buttons that share the row of the main one. */
  beside?: ReactNode;
  /** Takes the place of the link: a button of the scene's own. */
  action?: ReactNode;
  /** A photo between the words. */
  photo?: ReactNode;
  /** A silent copy that only holds the same place, for looking through a lens. */
  ghost?: boolean;
}

export function HeroWords({ heading, cta, href, rtl, children, beside, action, photo, ghost = false }: HeroWordsProps) {
  if (ghost) {
    return (
      <div className={cn("bk-h5-ui", wayOf(rtl))} aria-hidden="true">
        <p className="bk-h5-title">{heading}</p>
        <div className="bk-h5-foot invisible">
          {children}
          <div className="bk-h5-row">
            <span className="bk-h5-cta">{cta}</span>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={cn("bk-h5-ui", wayOf(rtl))}>
      <h1 className="bk-h5-title" data-i18n-field={typeof heading === "string" ? "heading_i18n" : undefined}>
        {heading}
      </h1>
      {photo && <div className="bk-h5-own">{photo}</div>}
      <div className="bk-h5-foot">
        {children}
        <div className="bk-h5-row">
          {action ??
            (cta && (
              <StoreLink className="bk-h5-cta" href={href} data-i18n-field="button_label_i18n">
                {cta}
              </StoreLink>
            ))}
          {beside}
        </div>
      </div>
    </div>
  );
}

/** The title, and the one that takes its place when the scene has played. */
export function TwoTitles({ heading, doneHeading, done }: { heading: string; doneHeading: string; done: boolean }) {
  return (
    <span className="bk-h5-say" data-done={done || undefined}>
      <span aria-hidden={done} data-i18n-field="heading_i18n">
        {heading}
      </span>
      <span aria-hidden={!done} data-i18n-field="done_heading_i18n">
        {doneHeading}
      </span>
    </span>
  );
}

/** The opening with a photo of the merchant's own. Ours leave room for the
 *  words; theirs does not, so the words keep to the look's colour and the
 *  photo fills the rest as it is. */
export function OwnPhotoHero({ image, className, ...words }: Pick<HeroWordsProps, "cta" | "href" | "rtl"> & { heading: string; image: string; className: string }) {
  return (
    <section className={cn("bk-h5", className)} data-own-photo="" {...titleProps(words.heading)}>
      <HeroStyle />
      <HeroWords {...words} photo={<Scene tall={image} vw={[100, 50]} eager />} />
    </section>
  );
}

/** The little arrows beside a hint: which way to drag. */
export function DragHint({ children }: { children: ReactNode }) {
  return (
    <p className="bk-h5-hint">
      <svg viewBox="0 0 34 14" aria-hidden="true">
        <path d="M3 7h28M8 2 3 7l5 5M26 2l5 5-5 5" />
      </svg>
      {children}
    </p>
  );
}

/** Lets the top of a photo run into the header above it. */
export function Melt() {
  return <div className="bk-h5-melt" aria-hidden="true" />;
}
