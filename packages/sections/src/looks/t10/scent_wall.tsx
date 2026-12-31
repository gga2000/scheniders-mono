// =====================================================================
// Section — scent_wall
// =====================================================================
// Everything the shop sells, as a wall of colour: each perfume a tile in
// its room, some of them tall. A row of filters over it narrows the wall
// to men's, women's, unisex or the discounted ones, as far as the shop has
// them. A perfume without a room shows its own photo.
//
// The wall says how many perfumes it holds, so it asks for the whole
// catalogue; where the shop is larger than a page loads, it says nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { formatCount, type CountForms } from "../../helpers/format";
import { readsRtl } from "../../helpers/reading";
import { CARDS_CSS } from "./home.styles";
import { perfumeOf } from "./perfume";
import { sourceOf } from "./photo";
import { PLAIN_WALL, cardRoomsSchema, roomOf, type CardRoom } from "./room";
import { COLUMN_CSS } from "./unit";
import { Wall } from "./wall.lazy";
import type { WallTile } from "./wall.client";
import { word } from "./words";

const schema = z.object({
  /** Each perfume's room, by its address in the shop. The look sets them; the editor shows no control. */
  rooms: cardRoomsSchema.describe("system"),
  heading_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  rooms: {},
  heading_i18n: { ar: "كل العطور", en: "All perfumes" },
};

const PERFUMES: Record<LocaleCode, CountForms> = {
  ar: { one: "عطر واحد", two: "عطرين", few: "{count} عطور", many: "{count} عطر", other: "{count} عطر" },
  en: { one: "1 perfume", other: "{count} perfumes" },
  ku: { other: "{count} بۆن" },
};

/** The widest a tile's photo is drawn, for the image service. */
const WIDEST = "(min-width:430px) 404px, 94vw";

function ScentWallRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const tiles = ctx.products.flatMap((product): WallTile[] => {
    const room = roomOf<CardRoom>(props.rooms, product);
    const photo = room?.photo ?? product.image_url;
    if (!photo) return [];
    const { src, srcSet } = sourceOf(photo, WIDEST);
    return [{ perfume: perfumeOf(product, locale), ground: room?.wall[1] ?? PLAIN_WALL[1], ...(room ? { ends: room.ends } : {}), src, ...(srcSet ? { srcSet } : {}) }];
  });
  if (tiles.length === 0) return null;
  return (
    <div className="rh" data-reads={readsRtl(locale) ? "rtl" : "ltr"}>
      <style href="bk-rh-column" precedence="bk-sections">
        {COLUMN_CSS}
      </style>
      <style href="bk-rh-cards" precedence="bk-sections">
        {CARDS_CSS}
      </style>
      <Wall
        tiles={tiles}
        heading={resolveI18n(props.heading_i18n, locale)}
        count={ctx.products_partial ? "" : formatCount(tiles.length, locale, PERFUMES[locale])}
        words={{
          all: word("all", locale),
          men: word("men", locale),
          women: word("women", locale),
          unisex: word("unisex", locale),
          upTo: word("upTo", locale),
          mostOrdered: word("mostOrdered", locale),
          isNew: word("isNew", locale),
        }}
        rtl={readsRtl(locale)}
      />
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scent_wall",
  category: "products",
  name: { en: "Scent wall", ar: "حايط العطور" },
  description: {
    en: "Everything you sell as a wall of colour tiles, some of them tall, with filters for men's, women's, unisex and discounted perfumes. Each stands in its room photo where it has one.",
    ar: "كل اللي تبيعه كحايط كارتات ملونة، بعضها طويل، وفوكه فلاتر: رجالي، نسائي، للجنسين واللي عليه خصم. كل عطر يوكف بصورة غرفته إذا إله وحدة.",
  },
  thumbnail: "/sections/scent_wall.svg",
  valid_on: ["home", "category", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: ScentWallRender,
};

registerSection(definition);
export default definition;
