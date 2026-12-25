// =====================================================================
// Screen heights on the editor's page of section pictures
// =====================================================================
// All the pictures of the "add section" window are drawn on one page, as tall
// as all its cards together. A section sized by the screen ("100svh") would be
// that tall too, so there every such height is read as a phone's.
// =====================================================================

/** What a small phone shows of a page, under its browser's bars. */
const PHONE_SCREEN_PX = 560;
const SCREEN_HEIGHT = /(\d*\.?\d+)[sld]?vh\b/g;

export function onPhoneScreen(css: string): string {
  return css.replace(SCREEN_HEIGHT, (_, share: string) => `${(Number(share) * PHONE_SCREEN_PX) / 100}px`);
}

function resize(style: CSSStyleDeclaration): void {
  const next = onPhoneScreen(style.cssText);
  if (next !== style.cssText) style.cssText = next;
}

function resizeRules(rules: CSSRuleList): void {
  for (const rule of Array.from(rules)) {
    if ("style" in rule) resize(rule.style as CSSStyleDeclaration);
    if ("cssRules" in rule) resizeRules(rule.cssRules as CSSRuleList);
  }
}

/** Reads the page's screen heights as a phone's, now and in every section
 *  drawn later. Returns the way to stop. */
export function keepPhoneScreen(): () => void {
  const read = new WeakSet<CSSStyleSheet>();
  const apply = (): void => {
    for (const sheet of Array.from(document.styleSheets)) {
      if (read.has(sheet)) continue;
      read.add(sheet);
      // A font's sheet, from another address, keeps its rules to itself.
      if (sheet.href && new URL(sheet.href).origin !== window.location.origin) continue;
      resizeRules(sheet.cssRules);
    }
    document.querySelectorAll<HTMLElement>('[style*="vh"]').forEach((el) => resize(el.style));
  };
  apply();
  const added = new MutationObserver(apply);
  added.observe(document, { childList: true, subtree: true });
  return () => added.disconnect();
}
