import { cn } from "../helpers/utils";

const CSS = `
@media (prefers-reduced-motion: no-preference) {
  .bk-gift-bar.moves > * { transition: transform calc(var(--bk-duration-base, 250ms) * 2.2) cubic-bezier(.22,1,.36,1); }
}
[data-bk-motion="reduce"] .bk-gift-bar > * { transition: none !important; }
`;

/** How far the cart has come to the gift, from the side reading starts on. */
export function GiftBar({ percent, moves, rtl }: { percent: number; moves: boolean; rtl: boolean }) {
  return (
    <div className={cn("bk-gift-bar h-2.5 overflow-hidden rounded-full bg-bk-ink/10", moves && "moves")}>
      <style href="bk-gift-bar" precedence="bk-sections">
        {CSS}
      </style>
      <div
        className="h-full rounded-full bg-bk-primary"
        style={{ transform: `translateX(${rtl ? 100 - percent : percent - 100}%)` }}
      />
    </div>
  );
}
