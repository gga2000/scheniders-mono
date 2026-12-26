/** Runs `start` once the page has loaded and the phone is free, so what it brings never slows the first view. Returns the way to call it off. */
export function whenIdle(start: () => void): () => void {
  let idle: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const whenFree = () => {
    // iPhones have no idle signal: a moment after the load does the same.
    if ("requestIdleCallback" in window) idle = window.requestIdleCallback(start, { timeout: 4000 });
    else timer = setTimeout(start, 1200);
  };
  if (document.readyState === "complete") whenFree();
  else window.addEventListener("load", whenFree, { once: true });
  return () => {
    window.removeEventListener("load", whenFree);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    clearTimeout(timer);
  };
}
