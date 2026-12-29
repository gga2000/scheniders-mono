// =====================================================================
// Section — photo_passage
// =====================================================================
// The walk between the rail and the rest of the shop: one photo and a few
// words. The look's own photo is three women who pass in front of the words,
// which are painted on the wall behind them; they walk on as the page is
// scrolled. A shop's own photo hangs from the rail as one large print, with
// the words beside it.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { FitLines, hangs, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isWalk } from "../cutout";
import { Bay } from "./bay";
import { RailStyle } from "./skin";

/** Letters in one line of the wall; more than two full lines take a third. */
const LINE = 9;
const LONG = 32;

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
  const alt = resolveI18n(props.image_alt_i18n, locale);
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const lines = posterLines(headline, LINE, headline.length > LONG ? 3 : 2);
  const body = resolveI18n(props.body_i18n, locale).trim();
  const link = resolveI18n(props.link_label_i18n, locale).trim();
  const href = props.link_href?.trim();
  const walk = isWalk(src);
  return (
    <section data-walk={walk || undefined} className={cn("t1r-pass font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}>
      <RailStyle />
      <div className="t1r-pass-words">
        {headline && (
          <h2 data-hangs={hangs(lines.at(-1) ?? "") || undefined} className="t1r-words t1r-pass-title font-bk-display" style={{ "--lines": lines.length } as CSSProperties}>
            <FitLines lines={lines} field={lines.length === 1 ? "headline_i18n" : undefined} />
          </h2>
        )}
        {body && (
          <p data-i18n-field="body_i18n" className="t1r-pass-say">
            {body}
          </p>
        )}
        {link && href && (
          <StoreLink href={href} data-i18n-field="link_label_i18n" className="t1r-go">
            {link}
          </StoreLink>
        )}
      </div>
      {walk ? (
        <div className="t1r-walk">
          <Image src={src} alt={alt} fill sizes="(max-width:1023px) 140vw, 72vw" unoptimized={!isOptimizableImageHost(src)} />
        </div>
      ) : (
        <Bay name="" image={src} alt={alt} room={[100, 34]} />
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "photo_passage",
  category: "story",
  name: { en: "Tall photo with a line", ar: "صورة طويلة وسطر" },
  description: {
    en: "One large photo on the rail with a few big words and a link. Shows once you add a photo.",
    ar: "صورة وحدة كبيرة على التعليقة وياها كم كلمة كبيرة ورابط. تظهر بعد ما تضيف صورة.",
  },
  thumbnail: "/sections/photo_passage.svg",
  valid_on: ["home", "about", "category"],
  schema,
  defaultProps,
  render: PhotoPassage,
};

registerSection(definition);
export default definition;
