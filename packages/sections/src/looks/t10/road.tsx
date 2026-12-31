// =====================================================================
// The road an order takes, from the form to the door
// =====================================================================
// A line that draws itself down the page as the shopper scrolls, with a stop
// for each step, then a buyer's comment and the shop's promise in gold. Every
// word is the shop's own claim, so all of it comes from its settings.
// Server-safe; ./motion draws the line.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import { StoreLink } from "../../helpers/store-context";
import { ICONS } from "./icons";
import type { RoadProps } from "./settings";
import { units } from "./unit";
import { wholeNumbers } from "./words";

export const ROAD_CSS = units(`
.rh-road{background:var(--rh-ink);color:#fff;padding:52u 22u 84u;--on:#fff}
.rh-road .rh-kick{color:rgba(255,255,255,.7)}
.rh-road.rh-lone{margin-top:0}
.rh-road h2{font:900 42u/1.18 var(--bk-font-display);letter-spacing:-.012em}
.rh-path{position:relative;margin-top:22u;padding:28u 82u 26u 0;display:grid;gap:34u;direction:ltr}
.rh-path>svg{position:absolute;right:0;top:0;width:64u;height:100%;overflow:visible}
.rh-path>svg path{fill:none;stroke-width:4;stroke-linecap:round;vector-effect:non-scaling-stroke}
.rh-path>svg path:first-child{stroke:rgba(255,255,255,.16)}
.rh-path>svg path:last-child{stroke:#fff}
.rh-dot{position:absolute;width:14u;height:14u;margin:-7u;border-radius:50%;background:var(--rh-ink);box-shadow:inset 0 0 0 3u rgba(255,255,255,.4);transition:transform .3s cubic-bezier(.34,1.56,.64,1),background-color .2s}
.rh-dot.rh-in{background:#fff;box-shadow:0 0 0 3u var(--rh-ink);transform:scale(1.14)}
.rh-live .rh-st{transition:opacity .35s,transform .45s cubic-bezier(.2,.7,.2,1)}
.rh-live .rh-st:not(.rh-in){opacity:.25;transform:translateX(-14u)}
.rh-live .rh-road[data-reads=ltr] .rh-st:not(.rh-in){transform:translateX(14u)}
.rh-road[data-reads=ltr] .rh-path{padding:28u 0 26u 82u}
.rh-road[data-reads=ltr] .rh-path>svg{right:auto;left:0}
.rh-st{direction:rtl;text-align:right}
.rh-road[data-reads=ltr] :is(.rh-st,.rh-tk,.rh-seven){direction:ltr;text-align:left}
.rh-st h4{font:800 21u/1.3 var(--bk-font-display)}
.rh-st p{font:500 13.5u/1.5 var(--bk-font-body);color:rgba(255,255,255,.7);margin-top:2u}
.rh-big{display:flex;align-items:baseline;gap:8u;margin-bottom:2u}
.rh-big b{font:900 78u/.92 var(--bk-font-display);direction:ltr;unicode-bidi:isolate;letter-spacing:-.03em}
.rh-big span{font:800 24u/1 var(--bk-font-display)}
.rh-chip{display:inline-flex;align-items:center;gap:7u;min-height:32u;padding:4u 12u;border-radius:999px;box-shadow:inset 0 0 0 1.5u rgba(255,255,255,.45);font:700 12.5u/1.3 var(--bk-font-display);margin-top:9u}
.rh-chip svg{width:16u;height:16u;flex:none}
.rh-tk{margin-top:8u;background:rgba(255,255,255,.08);border-radius:24u;padding:16u;direction:rtl}
.rh-tk small{display:block;font:600 12u/1.3 var(--bk-font-body);color:rgba(255,255,255,.62);margin-bottom:9u}
.rh-tk p{font:800 18u/1.55 var(--bk-font-display)}
.rh-tk b{display:block;font:600 12.5u/1.4 var(--bk-font-body);color:rgba(255,255,255,.7);margin-top:10u;text-wrap:balance}
.rh-seven{display:flex;align-items:center;gap:18u;margin-top:34u;direction:rtl}
.rh-disc7{flex:none;width:138u;height:138u;border-radius:50%;background:var(--rh-gold);color:var(--rh-ink);display:grid;place-content:center;text-align:center;--r:-8deg}
.rh-disc7 b{display:block;font:900 84u/.86 var(--bk-font-display)}
.rh-disc7 i{display:block;font:800 18u/1 var(--bk-font-display);font-style:normal;margin-top:2u}
.rh-seven h4{font:900 27u/1.25 var(--bk-font-display)}
.rh-seven p{font:500 15u/1.55 var(--bk-font-body);color:rgba(255,255,255,.82);margin-top:4u}
.rh-seven a{display:inline-block;margin-top:8u;font:700 13u/1 var(--bk-font-display);border-bottom:1.5u solid rgba(255,255,255,.6);padding-bottom:3u;color:inherit}
`);

/** The road's markup. `className` joins it to the page around it (a sheet over
 *  a room, or a part of the home page). */
export function Road({ road, locale, rtl, className = "" }: { road: RoadProps; locale: LocaleCode; rtl: boolean; className?: string }) {
  const say = (text: Parameters<typeof resolveI18n>[0]) => wholeNumbers(resolveI18n(text, locale));
  const { comment, promise } = road;
  const kicker = say(road.kicker_i18n);
  return (
    <div className={`rh-road ${className}`} data-rh-road="" data-reads={rtl ? "rtl" : "ltr"}>
      <style href="bk-rh-road" precedence="bk-sections">
        {ROAD_CSS}
      </style>
      <div className={rtl ? "rh-ar" : undefined}>
        {kicker && <span className="rh-kick rh-rv">{kicker}</span>}
        <h2 className="rh-rv">{say(road.heading_i18n)}</h2>
      </div>
      <div className="rh-path" data-rh-path="">
        <svg aria-hidden="true">
          <path />
          <path />
        </svg>
        {road.steps.map((step, i) => {
          const Icon = step.icon ? ICONS[step.icon] : null;
          const chip = say(step.chip_i18n);
          const body = say(step.body_i18n);
          return (
            <div key={i} className="rh-st" data-rh-stop="">
              {step.big && (
                <div className="rh-big">
                  <b>{step.big}</b>
                  <span>{say(step.unit_i18n)}</span>
                </div>
              )}
              <h4>{say(step.title_i18n)}</h4>
              {body && (
                <p>
                  <bdi>{body}</bdi>
                </p>
              )}
              {chip && (
                <span className="rh-chip">
                  {Icon && <Icon />}
                  {chip}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {comment && say(comment.text_i18n) && (
        <div className="rh-tk rh-rv">
          {say(comment.lead_i18n) && <small>{say(comment.lead_i18n)}</small>}
          <p>«{say(comment.text_i18n)}»</p>
          <b>{say(comment.by_i18n)}</b>
        </div>
      )}
      {promise && (
        <div className="rh-seven rh-rv">
          <div className="rh-disc7 rh-pop">
            <b className="rh-num">{promise.big}</b>
            <i>{say(promise.unit_i18n)}</i>
          </div>
          <div>
            <h4>{say(promise.title_i18n)}</h4>
            {say(promise.body_i18n) && <p>{say(promise.body_i18n)}</p>}
            {promise.link_href && say(promise.link_label_i18n) && <StoreLink href={promise.link_href}>{say(promise.link_label_i18n)}</StoreLink>}
          </div>
        </div>
      )}
    </div>
  );
}
