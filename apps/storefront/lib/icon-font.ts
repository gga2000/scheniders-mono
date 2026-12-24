// The icon font (Material Symbols Outlined, wght 400 FILL 1, only the names in
// helpers/icon-names.ts), served from the store's own address. It used to be a
// Google Fonts stylesheet: render-blocking, on a server the phone had not
// connected to yet, so on a slow link the page stayed blank about a second
// after it had fully arrived.
//
// The rules are Google's own, inlined in <head> after the app's stylesheets,
// where the link sat: `.material-symbols-outlined` must keep winning over the
// size utilities on the same element, or icons change size.
//
// `display: block`, not `swap`: this is a ligature font, so a fallback would
// paint the icon NAMES ("shopping_bag") as text until the file arrives.
import iconFontFile from "./icon-font-file.json";

export const ICON_FONT_PATH = `/icon-font/${iconFontFile.file}`;

export const ICON_FONT_CSS =
  `@font-face{font-family:'Material Symbols Outlined';font-style:normal;font-weight:400;font-display:block;src:url(${ICON_FONT_PATH}) format('woff2')}` +
  ".material-symbols-outlined{font-family:'Material Symbols Outlined';font-weight:normal;font-style:normal;font-size:24px;line-height:1;letter-spacing:normal;text-transform:none;display:inline-block;white-space:nowrap;word-wrap:normal;direction:ltr;-webkit-font-feature-settings:'liga';-webkit-font-smoothing:antialiased}";
