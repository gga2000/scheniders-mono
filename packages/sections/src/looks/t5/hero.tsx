// The frame every t5 opening shares. It fills the first screen under the
// header; the title sits at the top and the button at the bottom of a phone,
// and both stand on the left half of a computer. Sizes inside are in cqw and
// cqh, so a short laptop window gets a smaller scene, not a cut one.
// Server-safe.

import type { CSSProperties, ReactNode } from "react";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";
import { Scene } from "./scene";

const HERO_CSS = `
.bk-h5{--foot:22px;position:relative;overflow:hidden;height:clamp(500px,calc(100svh - 60px),860px);container-type:size;background:var(--ground);color:var(--ink);font-family:var(--bk-font-body);-webkit-tap-highlight-color:transparent}
.bk-h5 img{user-select:none;-webkit-user-drag:none;max-width:none}
.bk-h5 :focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.bk-h5-melt{position:absolute;left:0;right:0;top:var(--cut,0px);height:min(110px,18cqh);background:linear-gradient(var(--ground),transparent);pointer-events:none}
.bk-h5-ui{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:min(6cqw,4cqh) 20px var(--foot);pointer-events:none}
.bk-h5-title{position:relative;z-index:var(--title-z,3);margin:0;font-family:var(--bk-font-display);font-weight:var(--weight,800);font-size:calc(var(--size)*var(--fit,1));line-height:var(--line,1.14);text-wrap:balance;overflow-wrap:anywhere}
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
.bk-h5{height:clamp(440px,min(calc(100svh - 64px),60vw),1000px)}
.bk-h5-ui{inset:0 auto 0 5cqw;width:43cqw;justify-content:center;gap:min(3cqw,5cqh);padding:0}
.bk-h5-title{font-size:calc(var(--size-wide)*var(--fit,1))}
.bk-h5-foot{width:auto;justify-items:start}
.bk-h5-row{width:auto;order:-1}
.bk-h5-cta{width:auto;min-width:220px;order:-1}
.bk-h5-row>.bk-h5-cta{order:0}
.bk-h5-own{position:absolute;left:46cqw;top:0;width:49cqw;height:100%;margin:0}
}
@media (prefers-reduced-motion:reduce){.bk-h5-cta{transition:none}}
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

/** A title with more letters than its look has `room` for in two lines is set
 *  smaller, so it stays clear of the scene. Goes on the section. */
export const titleFit = (heading: string, room: number) =>
  ({ "--fit": Math.min(1, Math.max(0.5, room / heading.trim().length)).toFixed(2) }) as CSSProperties;

export interface HeroWordsProps {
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
      <h1 className="bk-h5-title" data-i18n-field="heading_i18n">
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

/** The opening with a photo of the merchant's own. Ours leave room for the
 *  words; theirs does not, so the words keep to the look's colour and the
 *  photo fills the rest as it is. */
export function OwnPhotoHero({ image, className, ...words }: Pick<HeroWordsProps, "cta" | "href" | "rtl"> & { heading: string; image: string; className: string }) {
  return (
    <section className={cn("bk-h5", className)} data-own-photo="" style={titleFit(words.heading, 26)}>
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
