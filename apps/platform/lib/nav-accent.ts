/**
 * The sidebar's brand colour: the Fermi mark and the open page's highlight.
 * "neon" is the original yellow (the default since Ali, 2026-11-29); "fermi"
 * is Fermi red («فيرمي الأبيض»). The rest of the app stays red either way.
 * The colour itself lives in app/globals.css as --nav-accent: :root holds the
 * default, and `data-accent` on <html> switches to any other pick.
 */
export const NAV_ACCENTS = ["neon", "fermi"] as const;
export type NavAccent = (typeof NAV_ACCENTS)[number];

export const NAV_ACCENT_STORAGE_KEY = "navAccent";
export const DEFAULT_NAV_ACCENT: NavAccent = "neon";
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

const OTHER_ACCENTS = NAV_ACCENTS.filter((accent) => accent !== DEFAULT_NAV_ACCENT);

/**
 * The head script that puts a saved non-default accent on <html> before the
 * first paint, so the sidebar never opens in one colour and then turns another.
 */
export const NAV_ACCENT_SCRIPT = `(function () {
  var accent = null;
  try { accent = localStorage.getItem(${JSON.stringify(NAV_ACCENT_STORAGE_KEY)}); } catch (e) { /* storage blocked: the sidebar opens in the default */ }
  if (${JSON.stringify(OTHER_ACCENTS)}.indexOf(accent) !== -1) document.documentElement.setAttribute(${JSON.stringify(NAV_ACCENT_ATTRIBUTE)}, accent);
})();`;
