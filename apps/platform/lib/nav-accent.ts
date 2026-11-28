/**
 * The sidebar's brand colour: the Fermi mark and the open page's highlight.
 * "fermi" is Fermi red (the default, «فيرمي الأبيض»); "neon" brings back the
 * original yellow there only (Ali, 2026-11-28). The colour itself lives in
 * app/globals.css as --nav-accent, switched by `data-accent` on <html>.
 */
export const NAV_ACCENTS = ["fermi", "neon"] as const;
export type NavAccent = (typeof NAV_ACCENTS)[number];

export const NAV_ACCENT_STORAGE_KEY = "navAccent";
export const DEFAULT_NAV_ACCENT: NavAccent = "fermi";
export const NAV_ACCENT_ATTRIBUTE = "data-accent";

/** A saved or picked value, anything unknown reading as the default. */
export function parseNavAccent(value: string | null | undefined): NavAccent {
    return NAV_ACCENTS.find((accent) => accent === value) ?? DEFAULT_NAV_ACCENT;
}

/** Puts the accent on <html>; the default needs no attribute. */
export function applyNavAccent(root: HTMLElement, accent: NavAccent): void {
    if (accent === DEFAULT_NAV_ACCENT) root.removeAttribute(NAV_ACCENT_ATTRIBUTE);
    else root.setAttribute(NAV_ACCENT_ATTRIBUTE, accent);
}

/**
 * The head script that puts a saved Neon accent on <html> before the first
 * paint, so the sidebar never shows red and then turns yellow.
 */
export const NAV_ACCENT_SCRIPT = `(function () {
  var accent = null;
  try { accent = localStorage.getItem(${JSON.stringify(NAV_ACCENT_STORAGE_KEY)}); } catch (e) { /* storage blocked: the sidebar opens in the default red */ }
  if (accent === "neon") document.documentElement.setAttribute(${JSON.stringify(NAV_ACCENT_ATTRIBUTE)}, "neon");
})();`;
