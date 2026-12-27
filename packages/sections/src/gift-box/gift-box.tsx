import Image from "next/image";
import { cn } from "../helpers/utils";

/** The shop's own time, so a slower or faster kit opens the box at its pace. */
const T = (times: number) => `calc(var(--bk-duration-base, 250ms) * ${times})`;

/**
 * Both states are drawn as they stand; the way between them is a transition,
 * so it can turn round half way. The lid's three moves (aside, up and over,
 * tipping) have a curve each: together they make its throw. Opening waits for
 * the bar to fill, closing waits for nothing.
 */
const CSS = `
.bk-gift-box [data-lid-x] { transform: translateX(54px); }
.bk-gift-box [data-lid-y] { transform: translateY(39px); }
.bk-gift-box [data-lid-tip] { transform: rotate(0deg); }
.bk-gift-box [data-gift] { transform: translateY(34px) rotate(0deg); }
.bk-gift-box.is-open [data-lid-x] { transform: translateX(17.5px); }
.bk-gift-box.is-open [data-lid-y] { transform: translateY(52px); }
.bk-gift-box.is-open [data-lid-tip] { transform: rotate(-76deg); }
.bk-gift-box.is-open [data-gift] { transform: translateY(0) rotate(4deg); }
@media (prefers-reduced-motion: no-preference) {
  .bk-gift-box.moves [data-lid-x] { transition: transform ${T(2)} cubic-bezier(.35,.1,.6,1); }
  .bk-gift-box.moves [data-lid-y] { transition: transform ${T(2)} cubic-bezier(.4,0,.7,3.2); }
  .bk-gift-box.moves [data-lid-tip] { transition: transform ${T(2)} cubic-bezier(.4,0,.5,1); }
  .bk-gift-box.moves [data-gift] { transition: transform ${T(1.2)} cubic-bezier(.4,0,.6,1); }
  .bk-gift-box.moves.is-open [data-lid-x] { transition: transform ${T(2.8)} cubic-bezier(.3,.2,.6,1) ${T(1.4)}; }
  .bk-gift-box.moves.is-open [data-lid-y] { transition: transform ${T(2.8)} cubic-bezier(.3,-4.4,.7,1) ${T(1.4)}; }
  .bk-gift-box.moves.is-open [data-lid-tip] { transition: transform ${T(2.8)} cubic-bezier(.4,.1,.4,1.18) ${T(1.4)}; }
  .bk-gift-box.moves.is-open [data-gift] { transition: transform ${T(2.6)} cubic-bezier(.3,1.45,.5,1) ${T(2.6)}; }
}
[data-bk-motion="reduce"] .bk-gift-box * { transition: none !important; }
`;

const RIBBON = "var(--bk-paper)";
const BOX = "var(--bk-primary)";

/**
 * The gift in its box, in the shop's colours: shut while the cart is not worth
 * it yet, then the lid leans on the side and the gift looks out. The words
 * beside it say the same, so nothing here is read out.
 */
export function GiftBox({
  open,
  moves,
  image,
  anyHost,
}: {
  open: boolean;
  /** The change into this state is the shopper's own, just now. */
  moves: boolean;
  image: string | null;
  /** A picture address the merchant pasted: any host, so it is not resized. */
  anyHost: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      data-gift-box={open ? "open" : "shut"}
      className={cn("bk-gift-box relative -my-0.5 h-[88px] w-24 shrink-0 origin-left scale-[.88] -me-3", open && "is-open", moves && "moves")}
    >
      <style href="bk-gift-box" precedence="bk-sections">
        {CSS}
      </style>
      <svg viewBox="0 0 96 88" className="absolute inset-0 h-full w-full">
        <rect x="26" y="41" width="56" height="20" rx="3" fill={BOX} />
        <rect x="26" y="41" width="56" height="20" rx="3" fill="#000" opacity=".38" />
      </svg>
      {/* The gift never shows below the box's own floor. */}
      <div className="absolute inset-x-0 top-0 h-[80px] overflow-hidden">
        <div
          data-gift
          className="absolute left-[34px] top-[7px] h-[42px] w-10 overflow-hidden rounded-[7px] border-2 border-[color:var(--bk-paper)] bg-bk-surface-alt"
        >
          {image &&
            (anyHost ? (
              // eslint-disable-next-line @next/next/no-img-element -- the address may be on any host a merchant pasted; next/image only serves allowlisted hosts
              <img src={image} alt="" className="h-full w-full object-cover" />
            ) : (
              <Image src={image} alt="" fill sizes="40px" className="object-cover" />
            ))}
        </div>
      </div>
      <svg viewBox="0 0 96 88" className="absolute inset-0 h-full w-full overflow-visible">
        <path d="M26 46h56v33a5 5 0 0 1-5 5H31a5 5 0 0 1-5-5z" fill={BOX} />
        <rect x="49" y="46" width="10" height="38" fill={RIBBON} />
        <g data-lid-x>
          <g data-lid-y>
            <g data-lid-tip>
              <g fill="none" stroke={RIBBON} strokeWidth="3.2" strokeLinejoin="round">
                <path d="M0 -8C-4 -17 -14 -17 -13 -11.500C-12.500 -8 -5 -7.500 0 -8z" />
                <path d="M0 -8C4 -17 14 -17 13 -11.500C12.500 -8 5 -7.500 0 -8z" />
              </g>
              <rect x="-32" y="-7" width="64" height="15" rx="4" fill={BOX} />
              <rect x="-32" y="-7" width="64" height="15" rx="4" fill="#000" opacity=".2" />
              <rect x="-5" y="-7" width="10" height="15" fill={RIBBON} />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
