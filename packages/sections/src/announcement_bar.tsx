// =====================================================================
// Section — announcement_bar
// =====================================================================
// Slim top-of-page announcement marquee. Distinct from `marquee_strip`
// (a mid-page band with full section padding): this is the thin promo
// bar that sits flush at the very top of every storefront page, in the
// `promo_bar` global slot. Chunky ink bottom border, a horizontally
// scrolling list of short offer messages. It is the single most-present
// chrome element in the Candy Bento design — so it ships by DEFAULT for
// every tenant via DEFAULT_SLOT_SECTION (see storefront-globals). A
// message that promises a service is decided by the store's settings
// (shownLabel, as trust_strip): the door check only while it is on, the
// delivery-time label as the store's delivery time.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { shownLabel } from "@scheniders/shared/service-promises";
import { promiseSettingsOf } from "./helpers/promise-settings";
import { i18nStringSchema } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const barBg = z.enum(["butter", "mint", "pink", "lilac", "sky", "ink"]);
const speedScale = z.enum(["slow", "normal", "fast"]);

const schema = z.object({
  messages_i18n: z.array(i18nStringSchema),
  bg: barBg,
  speed: speedScale,
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  // Every store on the platform takes cash on delivery and ships to every
  // governorate, so these hold for any merchant. A discount or a delivery time
  // here would be an offer the merchant never made: this bar is also the
  // storefront's fallback when a store sets no top bar of its own.
  messages_i18n: [
    { en: "Cash on delivery", ar: "الدفع عند الاستلام", ku: "پارەدان لە کاتی وەرگرتن" },
    { en: "Delivery to every governorate", ar: "توصيل لكل المحافظات", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
  ],
  bg: "butter",
  speed: "normal",
};

/** Background reads brand tokens only — the three decorative surfaces plus
 *  accent/primary/ink — so the bar recolours with the tenant. Enum keys are
 *  schema values and must not be renamed. */
/** What a screen reader calls the bar. */
const ANNOUNCEMENT: Record<LocaleCode, string> = { ar: "إعلان", en: "Announcement", ku: "ڕاگەیاندن" };

const BAR_BG: Record<z.infer<typeof barBg>, string> = {
  butter: "var(--bk-accent, #ffd84a)",
  mint: "var(--bk-decor-a, #7cf0bd)",
  pink: "var(--bk-primary, #ff5a8a)",
  lilac: "var(--bk-decor-b, #c5b6ff)",
  sky: "var(--bk-decor-c, #9ad8ff)",
  ink: "var(--bk-ink, #1a1a1a)",
};

function AnnouncementBar({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const settings = promiseSettingsOf(ctx.tenant);
  const messages = props.messages_i18n.flatMap((m) => {
    const shown = shownLabel(resolveI18n(m, locale), settings, locale);
    return shown ? [shown.text] : [];
  });

  if (!messages.length) return null;

  const durationSec =
    props.speed === "slow" ? 32 : props.speed === "fast" ? 14 : 20;
  // Each fill takes its own foreground token. Pink and ink used to share a
  // literal #ffffff, which on a dark kit (where ink is the light colour) put
  // white text on a near-white bar; the pastels take the ink that reads there.
  const fg =
    props.bg === "pink"
      ? "var(--bk-on-primary, #ffffff)"
      : props.bg === "ink"
        ? "var(--bk-surface, #ffffff)"
        : props.bg === "butter"
          ? "var(--bk-ink-on-accent, var(--bk-ink, #1a1a1a))"
          : "var(--bk-ink-on-decor, var(--bk-ink, #1a1a1a))";

  // Render the message list twice so the translateX(-50%) marquee loop
  // (see tailwind keyframes.marquee) seams invisibly at any viewport width.
  // The second is for the eye only: read out, every message would come twice.
  const series = (again: boolean) => (
    <span aria-hidden={again || undefined} className="inline-flex items-center">
      {messages.map((m, i) => (
        <span key={i} className="inline-flex items-center">
          <span className="font-label font-bold text-[11px] sm:text-xs uppercase tracking-[0.18em] px-4">
            {m}
          </span>
          <span aria-hidden="true" className="opacity-50 text-[10px]">
            ✦
          </span>
        </span>
      ))}
    </span>
  );

  return (
    <div
      className="overflow-hidden relative z-30 py-1.5"
      style={{
        backgroundColor: BAR_BG[props.bg],
        color: fg,
        borderBottom:
          "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
      }}
      role="region"
      aria-label={ANNOUNCEMENT[locale]}
    >
      <div
        className="inline-flex whitespace-nowrap animate-marquee will-change-transform motion-reduce:animate-none"
        style={{ animationDuration: `${durationSec}s` }}
      >
        {series(false)}
        {series(true)}
      </div>
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "announcement_bar",
  category: "content",
  name: { en: "Announcement bar", ar: "شريط الإعلان" },
  description: {
    en: "Slim scrolling promo bar pinned at the top of every page.",
    ar: "شريط إعلاني رفيع ومتحرّك يطلع فوق كل صفحة.",
  },
  thumbnail: "/sections/marquee_strip.svg",
  valid_on: ["home", "category", "product", "cart", "checkout", "about", "faq"],
  schema,
  defaultProps,
  render: AnnouncementBar,
  withCurrentCopy: withPromiseCopy<Props>("announcement_bar"),
  promiseFields: { "messages_i18n[]": { kind: "label" } },
};

registerSection(definition);
export default definition;
