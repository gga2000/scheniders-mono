/**
 * The admin app's screen kit (build plan base, 16 Dec): the parts every new
 * page is made of, so the status page, the trial track, the all-orders
 * stream and the rest read as one product with the Subscription cards and
 * the shop window. Look rules: one answer first (HeroStrip), pictures before
 * tables (SlotStrip, HourBars, MeterRow), colour only where action is needed
 * (TONE), three motions only (LiveDot, CountUp, new cards), text never under
 * 13 px, no emojis.
 *
 * Nearly every page loads this file whole, so a part that only a page or two
 * use is imported from its own file instead: ./scroll-box.
 */
export { TONE, type Tone } from "./tone";
export { useReducedMotion } from "./reduced-motion";
export { CountUp } from "./count-up";
export { HeroStrip, HeroCell, INK_BAND, type HeroNoteTone } from "./hero-strip";
export { ToneChip } from "./tone-chip";
export { IconTile } from "./icon-tile";
export { StripCard } from "./strip-card";
export { Panel } from "./panel";
export { LiveDot } from "./live-dot";
export { EmptyState } from "./empty-state";
export { MeterRow } from "./meter-row";
export { SlotLegend, SlotStrip, type Slot, type SlotState } from "./slot-strip";
export { HourBars } from "./hour-bars";
export { PageHead } from "./page-head";
export { Segmented } from "./segmented";
export { SkeletonRows } from "./skeleton-rows";
export { ChartTooltip } from "./chart-tooltip";
export { TABLE_HEAD } from "./table-head";
export { FIELD } from "./field";
export { BUTTON_SHAPE, DARK_FILL, DEAD_BUTTON, MAIN_BUTTON, QUIET_BUTTON, QUIET_FILL } from "./buttons";
