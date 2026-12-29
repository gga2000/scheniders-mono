// The place a product's clip plays: a layer over its photo, inside the photo's
// own frame. The photo is drawn by the card as always; this only marks where
// the clip goes and says how long it is. One player on the page (clip-player)
// finds the marks and puts its single <video> in the right one, so a card costs
// a few bytes of HTML and no script. Server-safe. No clip, no markup.

import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { readsRtl } from "./reading";
import { isBuyable } from "./stock";
import { cn } from "./utils";

const CLIP_CSS = `
[data-clip] video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity var(--bk-duration-base,250ms) ease-out}
[data-clip][data-playing] video{opacity:1}
[data-clip-bars],[data-clip-on],[data-clip-off],[data-clip][data-playing] [data-clip-play]{display:none}
[data-clip][data-playing] [data-clip-bars]{display:flex}
[data-clip-bars] i{width:2px;height:100%;background:currentColor;transform-origin:50% 100%;animation:bk-clip-bar .9s ease-in-out infinite alternate}
[data-clip-bars] i:nth-child(2){animation-duration:.6s}
[data-clip-bars] i:nth-child(3){animation-duration:.75s}
@keyframes bk-clip-bar{from{transform:scaleY(.3)}to{transform:scaleY(1)}}
button[data-clip-badge][data-sound]>[data-clip-bars]{display:none!important}
[data-clip][data-playing] button[data-sound=off] [data-clip-off],[data-clip][data-playing] button[data-sound=on] [data-clip-on]{display:block}
@media (prefers-reduced-motion:reduce){[data-clip] video{transition:none}[data-clip-bars] i{animation:none}}
`;

const LABEL = {
  play: { ar: "شغّل المقطع", en: "Play the clip", ku: "کلیپەکە لێبدە" },
  mute: { ar: "طفّي الصوت", en: "Turn the sound off", ku: "دەنگ بکوژێنەوە" },
  unmute: { ar: "شغّل الصوت", en: "Turn the sound on", ku: "دەنگ هەڵکە" },
} as const;

const clock = (seconds: number) => `0:${String(Math.round(seconds)).padStart(2, "0")}`;

interface ClipMarkProps {
  product: Pick<Product, "clip">;
  /** The badge's corner, away from the card's own tags. Physical sides: the
   *  store stays left-to-right in every language. */
  corner?: "top-left" | "top-right" | "bottom-right";
  className?: string;
}

const CORNER = {
  "top-left": "left-2 top-2",
  "top-right": "right-2 top-2",
  "bottom-right": "bottom-3 right-3",
} as const;

/** `inline-flex` with physical spacing, so it reads the same inside a card
 *  that turned itself right-to-left. */
const BADGE =
  "absolute z-10 inline-flex items-center gap-1 rounded-full px-2 font-bk-body text-[11px] font-semibold tabular-nums [direction:ltr]";
/** The same dark glass in every design: it sits on a photo, not on the page. */
const BADGE_COLOR = { backgroundColor: "rgb(20 16 14 / 0.62)", color: "#fff" };

function PlayIcon() {
  return (
    <svg data-clip-play viewBox="0 0 10 10" width="9" height="9" fill="currentColor" aria-hidden="true">
      <path d="M2 1.2v7.6c0 .4.5.7.8.4l5.6-3.8c.3-.2.3-.6 0-.8L2.8.8C2.5.5 2 .8 2 1.2Z" />
    </svg>
  );
}

function Bars() {
  return (
    <span data-clip-bars aria-hidden="true" className="h-2.5 items-end gap-[2px]">
      <i />
      <i />
      <i />
    </span>
  );
}

function ClipStyle() {
  return (
    <style href="bk-clip" precedence="bk-sections">
      {CLIP_CSS}
    </style>
  );
}

/** In a card: a tap opens the product as always, so nothing here takes it. */
export function ClipMark({ product, corner = "top-left", className }: ClipMarkProps) {
  const clip = product.clip;
  if (!clip) return null;
  return (
    <span data-clip={clip.url} className={cn("pointer-events-none absolute inset-0 block", className)}>
      <ClipStyle />
      <span data-clip-badge aria-hidden="true" className={cn(BADGE, "py-0.5", CORNER[corner])} style={BADGE_COLOR}>
        <PlayIcon />
        <Bars />
        {clock(clip.seconds)}
      </span>
    </span>
  );
}

/** In a look's card, right after the photo: the badge sits where a line of
 *  text ends, away from the tags, and a sold-out product plays nothing. A card
 *  whose own tag or button hangs there puts it where a line starts. */
export function CardClip({ product, locale, side = "end" }: { product: Product; locale: LocaleCode; side?: "start" | "end" }) {
  const onLeft = readsRtl(locale) === (side === "end");
  return isBuyable(product) ? <ClipMark product={product} corner={onLeft ? "top-left" : "top-right"} /> : null;
}

/** On the product page: the badge is a button. It starts the clip when it is
 *  resting (also on a line too weak for clips to start alone) and, while it
 *  plays, turns its sound on and off. The player answers the tap. */
export function ClipStage({ product, locale, className }: { product: Pick<Product, "clip">; locale: LocaleCode; className?: string }) {
  const clip = product.clip;
  if (!clip) return null;
  return (
    <span data-clip={clip.url} data-clip-main className={cn("pointer-events-none absolute inset-0 z-[5] block", className)}>
      <ClipStyle />
      <button
        type="button"
        data-clip-badge
        data-sound={clip.sound ? "off" : undefined}
        data-label-play={LABEL.play[locale]}
        data-label-mute={LABEL.mute[locale]}
        data-label-unmute={LABEL.unmute[locale]}
        aria-label={LABEL.play[locale]}
        className={cn(
          BADGE,
          "pointer-events-auto min-h-11 min-w-11 justify-center px-3.5 text-[13px] transition-transform duration-bk-fast active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ring-bk-focus",
          CORNER["bottom-right"],
        )}
        style={BADGE_COLOR}
      >
        <PlayIcon />
        <Bars />
        <svg data-clip-off viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6.5 9H3v6h3.5L11 19V5ZM16 9.5l5 5M21 9.5l-5 5" />
        </svg>
        <svg data-clip-on viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6.5 9H3v6h3.5L11 19V5ZM15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.2a8.2 8.2 0 0 1 0 11.6" />
        </svg>
        {clock(clip.seconds)}
      </button>
    </span>
  );
}
