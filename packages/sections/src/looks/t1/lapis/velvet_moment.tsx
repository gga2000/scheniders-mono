// =====================================================================
// Section — velvet_moment
// =====================================================================
// One photo of a piece being worn and one line of type, edge to edge. On a
// phone the line sits in the dark space at the top of the photo; on a
// computer the photo runs to the far edge of the screen and sinks into the
// page's own blue on the side where the line stands. Without a photo the line stands alone.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn, PRESSABLE } from "../../../helpers/utils";

const schema = z.object({
  image_url: z.string().describe("image"),
  title_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  link_label_i18n: i18nStringOptional,
  link_href: z.string().optional(),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "",
  title_i18n: { ar: "قطعة تبقى وياك", en: "A piece that stays with you", ku: "پارچەیەک کە لەگەڵت دەمێنێتەوە" },
  body_i18n: {
    ar: "اختار على راحتك، واسألنا عن أي قطعة قبل ما تطلب.",
    en: "Take your time choosing, and ask us about any piece before you order.",
    ku: "بە ئارامی هەڵبژێرە، و پێش داواکردن لەبارەی هەر پارچەیەک پرسیارمان لێ بکە.",
  },
  link_label_i18n: { ar: "كل القطع", en: "All the pieces", ku: "هەموو پارچەکان" },
  link_href: "/products",
};

function VelvetMoment({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const title = resolveI18n(props.title_i18n, locale).trim();
  const body = resolveI18n(props.body_i18n, locale).trim();
  const label = resolveI18n(props.link_label_i18n, locale).trim();
  const image = props.image_url.trim();
  if (!title && !body && !image) return null;

  const words = (
    <div className={cn("relative z-[1] px-6 md:px-0", image ? "pt-12 md:ps-[max(2rem,calc((100vw-var(--look-room,72rem))/2))] md:pt-0" : "mx-auto max-w-[var(--look-room,72rem)] py-bk-xl md:px-8 xl:px-0")}>
      {title && (
        <h2 data-i18n-field="title_i18n" className="max-w-[9em] text-balance font-bk-display text-[2.5rem] font-medium leading-[1.25] text-bk-ink md:text-[4.75rem] md:leading-[1.2]">
          {title}
        </h2>
      )}
      {body && (
        <p data-i18n-field="body_i18n" className="mt-3 max-w-[30ch] font-bk-body text-base leading-[1.8] text-bk-ink/85 md:mt-5 md:text-lg">
          {body}
        </p>
      )}
      {label && props.link_href && (
        <StoreLink
          href={props.link_href}
          data-i18n-field="link_label_i18n"
          className={cn("mt-3 inline-flex min-h-11 items-center font-bk-body text-base font-semibold text-bk-primary underline decoration-1 underline-offset-[7px] md:mt-6", PRESSABLE)}
        >
          {label}
        </StoreLink>
      )}
    </div>
  );

  return (
    <section data-velvet-moment className={cn("relative overflow-hidden", rtl && "[direction:rtl]")}>
      <div className={cn(image && "md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center")}>
        {words}
        {image && (
          <div className="absolute inset-0 md:relative md:inset-auto md:h-[clamp(34rem,86svh,54rem)]">
            <Image
              src={image}
              alt=""
              fill
              sizes="(max-width: 767px) 100vw, 60vw"
              unoptimized={!isOptimizableImageHost(image)}
              className={cn("lz-moment-photo object-cover object-bottom", rtl && "lz-moment-rtl")}
            />
          </div>
        )}
        {/* The photo sets the section's height on a phone. */}
        {image && <div aria-hidden="true" className="aspect-[1/1.02] md:hidden" />}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "velvet_moment",
  category: "story",
  name: { en: "Photo and one line", ar: "صورة وسطر واحد" },
  description: {
    en: "A dark photo of a piece being worn that melts into the page, with one line of words.",
    ar: "صورة غامقة لقطعة ملبوسة تذوب بلون الصفحة، وياها سطر كلام واحد.",
  },
  thumbnail: "/sections/velvet_moment.svg",
  valid_on: ["home", "about", "category"],
  schema,
  defaultProps,
  render: VelvetMoment,
};

registerSection(definition);
export default definition;
