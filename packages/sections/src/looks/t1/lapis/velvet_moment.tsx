// =====================================================================
// Section — velvet_moment (the Lapis departments)
// =====================================================================
// A photo of someone wearing the shop's pieces, and beside it a question and
// the departments that answer it, in large words. A shop's photo keeps its
// edge and the words stand beside it, so they read next to any picture. Our
// own photo has a wall in the look's blue: there the photo goes on as the
// page, and a computer sets the words on its free side. A department shows
// only while it has something in it. No photo: the words stand alone.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buildDrawerCategories } from "../../../site_header.drawer-data";
import { isOnLapisWall } from "../cutout";
import { LapisStyle } from "./skin";
import { GoldTitle } from "./title";

const schema = z.object({
  image_url: z.string().describe("image"),
  /** Where the person stands in the photo, left to right, in percent: what a
   *  phone keeps of a wide picture, and the side the words leave free. */
  focus_x: z.number().int().min(0).max(100).optional(),
  title_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  link_label_i18n: i18nStringOptional,
  link_href: z.string().optional(),
});

type Props = z.infer<typeof schema>;

const LIMIT = 6;

const defaultProps: Props = {
  image_url: "",
  title_i18n: { ar: "شنو بخاطرك؟", en: "What’s on your mind?", ku: "چیت لە دڵدایە؟" },
  link_label_i18n: { ar: "كل القطع", en: "All the pieces", ku: "هەموو پارچەکان" },
  link_href: "/products",
};

function VelvetMoment({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const title = resolveI18n(props.title_i18n, locale).trim();
  const body = resolveI18n(props.body_i18n, locale).trim();
  const label = resolveI18n(props.link_label_i18n, locale).trim();
  const image = props.image_url.trim();
  if (!title && !body && !image) return null;
  const departments = buildDrawerCategories(ctx.categories, ctx.products, ctx.category_product_ids).slice(0, LIMIT);
  const beside = image !== "" && props.focus_x !== undefined;
  // On a phone the words stand two in a row: the longest sets their size.
  const longest = Math.max(...departments.map((d) => d.label.length), label.length);

  return (
    <section
      data-velvet-moment={departments.length}
      data-melts={isOnLapisWall(image) || undefined}
      data-side={beside ? (Number(props.focus_x) < 50 ? "right" : "left") : undefined}
      aria-label={title || undefined}
      className={cn("t1l-moment font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
      style={beside ? ({ "--focus": `${props.focus_x}%` } as CSSProperties) : undefined}
    >
      <LapisStyle />
      <div className="t1l-moment-words">
        {title && <GoldTitle title={title} />}
        {body && (
          <p data-i18n-field="body_i18n" className="t1l-moment-body">
            {body}
          </p>
        )}
        <ul className="font-bk-display" style={{ "--longest": longest } as CSSProperties}>
          {departments.map((d) => (
            <li key={d.id}>
              <StoreLink href={d.href}>{d.label}</StoreLink>
            </li>
          ))}
          {label && props.link_href && (
            <li>
              <StoreLink href={props.link_href} data-i18n-field="link_label_i18n">
                {label}
              </StoreLink>
            </li>
          )}
        </ul>
      </div>
      {image && (
        <div className="t1l-moment-photo">
          <Image src={image} alt="" fill sizes="(max-width: 1023px) 190vw, 100vw" unoptimized={!isOptimizableImageHost(image)} />
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "velvet_moment",
  category: "story",
  name: { en: "Photo with the departments", ar: "صورة وياها الأقسام" },
  description: {
    en: "A photo of your pieces being worn, with a question beside it and your departments in large words.",
    ar: "صورة لقطعك وهي ملبوسة، يمها سؤال وأقسامك بكلمات كبيرة.",
  },
  thumbnail: "/sections/velvet_moment.svg",
  valid_on: ["home", "about", "category"],
  schema,
  defaultProps,
  render: VelvetMoment,
};

registerSection(definition);
export default definition;
