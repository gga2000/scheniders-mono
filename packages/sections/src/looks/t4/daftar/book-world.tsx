// =====================================================================
// Section — book_world
// =====================================================================
// The opening of a bookshop: a whole city cut from paper stands up out of
// an open book, and a gold moon rises behind it. Three layers, so the moon
// really comes up from behind the roofs. The photos are the merchant's to
// change: the city's has no background, the moon is any round picture.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Title } from "../shell/title";
import { BOOK_WORLD_CSS } from "./book-world.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  subheading_i18n: i18nStringOptional,
  link_label_i18n: i18nStringOptional,
  /** What stands up out of the page, with no background; upright screens. */
  image_url: z.string().describe("image"),
  /** The same for wide screens; the upright one when empty. */
  wide_image_url: z.string().describe("image"),
  /** What rises behind it. */
  moon_url: z.string().describe("image"),
});

export type Props = z.infer<typeof schema>;

const photo = (name: string) => `/example-products/looks/t4_daftar/${name}.webp`;

const defaultProps: Props = {
  heading_i18n: { ar: "كل كتاب بيه دنيا", en: "Every book holds a world", ku: "هەر کتێبێک دنیایەکە" },
  subheading_i18n: { ar: "دفاتر وأقلام وشغل إيد", en: "Notebooks, pens and handmade things", ku: "دەفتەر و قەڵەم و کاری دەست" },
  link_label_i18n: { ar: "ادخل للمكتبة", en: "Enter the shop", ku: "وەرە ناو کتێبخانە" },
  image_url: photo("city"),
  wide_image_url: photo("city-wide"),
  moon_url: photo("moon"),
};

function BookWorldRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const sub = resolveI18n(props.subheading_i18n, locale);
  const link = resolveI18n(props.link_label_i18n, locale);
  return (
    <section className={cn("t4bw", rtl && "[direction:rtl]")} data-latin={!rtl || undefined}>
      <LookStyle id="book-world" css={BOOK_WORLD_CSS} />
      <div className="t4bw-words">
        <Title as="h1" text={resolveI18n(props.heading_i18n, locale)} field="heading_i18n" />
        {sub && <p data-i18n-field="subheading_i18n">{sub}</p>}
      </div>
      <div className="t4bw-sky">
        {props.moon_url && (
          <div className="t4bw-moon">
            <Photo src={props.moon_url} alt="" sizes="(orientation: portrait) and (max-width: 899px) 46vw, 19vw" priority className="object-contain" />
          </div>
        )}
        {props.image_url && (
          <div className="t4bw-city">
            <Photo src={props.image_url} alt="" sizes="(orientation: portrait) and (max-width: 899px) 100vw, 1px" priority className="t4bw-tall" />
            <Photo src={props.wide_image_url || props.image_url} alt="" sizes="(orientation: portrait) and (max-width: 899px) 1px, 100vw" priority className="t4bw-wide" />
          </div>
        )}
      </div>
      {link && (
        <StoreLink href="/products" className="t4bw-go">
          <span data-i18n-field="link_label_i18n">{link}</span>
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
        </StoreLink>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "book_world",
  category: "hero",
  name: { en: "A world out of a book", ar: "دنيا تطلع من كتاب" },
  description: {
    en: "A paper city stands up out of an open book and a gold moon rises behind it, with your words above.",
    ar: "مدينة ورق تطلع من كتاب مفتوح ووراها قمر ذهبي، وكلامك فوقها.",
  },
  thumbnail: "/sections/book_world.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BookWorldRender,
};

registerSection(definition);
export default definition;
