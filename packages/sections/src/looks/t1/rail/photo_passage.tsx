// =====================================================================
// Section — photo_passage
// =====================================================================
// One tall photo and one short line: the walk between the rail and the rest
// of the shop. On a phone the photo runs edge to edge and the line stands on
// the page's own colour over its foot, so it reads on any photo. On a
// computer the photo hangs down one half of the screen from the rail, and
// the line has the other half to itself.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { RailLine, RailStyle } from "./parts";

const schema = z.object({
  image_url: z.string().describe("image"),
  image_alt_i18n: i18nStringOptional,
  headline_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  link_label_i18n: i18nStringOptional,
  link_href: z.string().optional(),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "",
  headline_i18n: { ar: "تمشين وهي تمشي وياچ", en: "Made to move when you do", ku: "لەگەڵ هەنگاوت دەجووڵێت" },
  link_label_i18n: { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" },
  link_href: "/products",
};

function PhotoPassage({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const src = props.image_url.trim();
  if (!src) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const body = resolveI18n(props.body_i18n, locale).trim();
  const link = resolveI18n(props.link_label_i18n, locale).trim();
  const href = props.link_href?.trim();
  const words = headline || body || (link && href);
  return (
    <section className={cn("relative lg:grid lg:grid-cols-[38fr_62fr]", rtl ? "[direction:rtl] text-right" : "text-left")}>
      <RailStyle />
      <RailLine className="absolute inset-x-0 top-0 z-10 hidden lg:block" />
      {/* The photo is on the far side: the line is read first. */}
      <div className={cn("relative aspect-[9/14] w-full overflow-hidden bg-bk-surface-alt lg:order-2 lg:aspect-auto lg:h-[min(100svh,max(62rem,46vw))]", !words && "lg:col-span-2")}>
        <Image
          src={src}
          alt={resolveI18n(props.image_alt_i18n, locale)}
          fill
          sizes="(max-width: 1023px) 100vw, 60vw"
          unoptimized={!isOptimizableImageHost(src)}
          className="object-cover object-[36%_62%] lg:object-[50%_42%]"
        />
      </div>
      {words && (
        <div className="relative -mt-14 me-10 bg-bk-surface px-5 pb-2 pt-7 lg:order-1 lg:m-0 lg:flex lg:flex-col lg:items-start lg:justify-center lg:bg-transparent lg:px-[max(2rem,calc((100vw-var(--look-room,80rem))/2))] lg:pe-8 lg:py-16">
          {headline && (
            <h2 data-i18n-field="headline_i18n" className="max-w-[11em] text-balance font-bk-display text-[34px] leading-[1.6] text-bk-ink lg:text-[clamp(48px,4.4vw,84px)] lg:leading-[1.5]">
              {headline}
            </h2>
          )}
          {body && (
            <p data-i18n-field="body_i18n" className="mt-3 max-w-[40ch] font-bk-body text-base leading-[1.9] text-bk-ink-soft">
              {body}
            </p>
          )}
          {link && href && (
            <StoreLink
              href={href}
              data-i18n-field="link_label_i18n"
              className="group mt-3 inline-flex min-h-12 items-center gap-2 font-bk-body text-base font-medium text-bk-primary focus-visible:outline-2 focus-visible:outline-bk-primary lg:mt-6"
            >
              <span className="underline decoration-bk-primary/35 underline-offset-8 group-hover:decoration-bk-primary">{link}</span>
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
            </StoreLink>
          )}
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "photo_passage",
  category: "story",
  name: { en: "Tall photo with a line", ar: "صورة طويلة وسطر" },
  description: {
    en: "One tall photo with one short line and a link. Shows once you add a photo.",
    ar: "صورة وحدة طويلة وياها سطر قصير ورابط. تظهر بعد ما تضيف صورة.",
  },
  thumbnail: "/sections/photo_passage.svg",
  valid_on: ["home", "about", "category"],
  schema,
  defaultProps,
  render: PhotoPassage,
};

registerSection(definition);
export default definition;
