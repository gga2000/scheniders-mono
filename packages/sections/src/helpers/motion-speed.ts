/**
 * How fast this shop's motion runs, for what is animated from a script: 1 at
 * the kit's normal speed, more when the merchant picked slower, 0 when nothing
 * may move (the merchant's brand kit or the shopper's phone says so, or nobody
 * is looking).
 */
export function motionSpeed(): number {
  if (typeof document.body.animate !== "function" || document.hidden) return 0;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
  const kit = document.querySelector<HTMLElement>("[data-bk-motion]");
  if (kit?.dataset.bkMotion === "reduce") return 0;
  const base = kit ? parseFloat(getComputedStyle(kit).getPropertyValue("--bk-duration-base")) : NaN;
  return Number.isFinite(base) && base > 0 ? Math.min(1.4, Math.max(0.7, base / 250)) : 1;
}
