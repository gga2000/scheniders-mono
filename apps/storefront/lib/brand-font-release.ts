// =====================================================================
// brand-font-release — fonts start downloading after the page's scripts
// =====================================================================
// The root layout sets the brand font variables to their fallbacks only
// (brandFontFirstPaintVars), so the first paint names no font file. This
// script, inlined in the document head, sets them to the full stacks once
// every script the page loads from /_next/static/ has finished downloading
// (the `nomodule` polyfills, which current browsers skip, do not count),
// which is when the fonts start. Chrome fetches a font at a higher priority
// than an async script, so fonts requested at first layout used to queue
// ahead of the scripts: on a slow phone link the order form answered taps at
// 4.3 s instead of 2.8 s, and the fonts still finished at 5.0 s instead of
// 4.5 s.
//
// Inline, not a React effect: it must also work when hydration is late or
// fails, so it needs a deadline of its own, and it runs before React exists.
// The browser-without-JavaScript case is covered by a <noscript> rule in the
// layout.
// =====================================================================

/** How long to wait for the page's scripts before starting the fonts anyway
 *  (a script that never loads must not leave a store in the fallback font). */
export const BRAND_FONT_RELEASE_DEADLINE_MS = 6000;

/**
 * Self-contained on purpose: `brandFontReleaseScript` serialises it into the
 * page, so it may not use anything declared outside its own body (a test
 * runs it with nothing else in scope). ES5 statements only.
 */
export function releaseBrandFonts(vars: Record<string, string>, deadlineMs: number): void {
  const root = document.documentElement;
  const started = Date.now();
  let released = false;

  function release(): void {
    if (released) return;
    released = true;
    for (const name in vars) {
      if (Object.prototype.hasOwnProperty.call(vars, name)) root.style.setProperty(name, vars[name]);
    }
  }

  function scriptsLoaded(): boolean {
    // `nomodule` is Next's polyfill bundle, which a current browser never fetches.
    const scripts = document.querySelectorAll<HTMLScriptElement>(
      'script[src*="/_next/static/"]:not([nomodule])',
    );
    const entries = performance.getEntriesByType("resource");
    const seen: Record<string, true> = {};
    for (let i = 0; i < entries.length; i++) seen[entries[i].name] = true;
    for (let j = 0; j < scripts.length; j++) {
      if (!seen[scripts[j].src]) return false;
    }
    return true;
  }

  function poll(): void {
    if (released) return;
    // `readyState` leaves "loading" once the whole document is parsed, so
    // every script tag of the page is in the DOM by then.
    if ((document.readyState !== "loading" && scriptsLoaded()) || Date.now() - started > deadlineMs) {
      release();
    } else {
      setTimeout(poll, 100);
    }
  }

  poll();
}

/** The inline script for the document head. `<` is escaped so a value can
 *  never close the tag. */
export function brandFontReleaseScript(vars: Record<string, string>): string {
  const json = JSON.stringify(vars).replace(/</g, "\\u003c");
  return `(${releaseBrandFonts.toString()})(${json},${BRAND_FONT_RELEASE_DEADLINE_MS});`;
}

/** The no-JavaScript rule: the full stacks, ahead of the inline style. */
export function brandFontNoScriptCss(vars: Record<string, string>): string {
  const declarations = Object.entries(vars)
    .map(([name, stack]) => `${name}:${stack} !important`)
    .join(";");
  return `html{${declarations}}`;
}
