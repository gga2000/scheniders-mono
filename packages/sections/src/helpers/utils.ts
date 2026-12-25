// `cn` lives in @scheniders/shared — re-export so internal helpers/sections
// can import it from a single stable path.
export { cn } from "@scheniders/shared";

/** Press/hover feedback for tappable cards and links. Touch has no hover,
 *  so the `active:` step is what makes the primary device feel alive.
 *  Lives here (not in `primitives.tsx`) because that module is "use client":
 *  a plain string exported from a client module turns into an opaque client
 *  reference when a server-rendered section imports it. */
export const PRESSABLE =
  "transition-[transform,box-shadow,opacity] duration-bk-fast motion-reduce:transition-none hover:opacity-90 active:scale-[0.98]";

/** Where a bar pinned to the bottom of the screen lies: over the page and under
 *  the header, whose open menu fills the screen (headers are z-40). */
export const SCREEN_BAR_LAYER = "z-[35]";

/** The edge of a form field. The kit's own outline, or a thin readable line on
 *  a kit without outlines, where a field would otherwise be invisible on a
 *  card of its own colour (--bk-field-border). */
export const FIELD_BORDER =
  "var(--bk-field-border, var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a))";

/** On computer screens (lg), side padding that keeps a section's content
 *  to the page's 72rem content box (the header's and footer's width) while
 *  the section's own background still runs edge to edge. Card bands (the
 *  floating hero, the about photo) use it to line up with the header. Here,
 *  not in `primitives.tsx`, for the same reason as PRESSABLE. The spaces
 *  around the minus are underscores: a test bans "-7" in rendered html. */
export const LG_CONTENT_BOX = "lg:px-[max(2rem,calc((100%_-_72rem)/2))]";
