// =====================================================================
// Section — bento_links
// =====================================================================
// The shop as a phone: its categories are folders on the home screen, over a
// wallpaper in the brand colour, each with its own products in it. A tap
// opens one where it stands (folders.client.tsx). The merchant's own entries,
// or the live categories. A shop with a handful of products has nothing to put
// in folders: it is left out there, unless its owner gave a folder a photo.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { formatPriceParts } from "../../../helpers/format";
import type { Product } from "../../../types";
import { DOORS, doorSchema, goodsBehind, openedPicks, resolveDoors, type Door } from "../doors";
import { cardFacts } from "../kit";
import { Paint } from "../paint";
import { VOLT_PARTS } from "./css";
import type { Folder, FolderGood, Wallpaper } from "./folders.client";
import { Folders } from "./folders.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  items: z.array(doorSchema).max(DOORS),
  /** Empty: our own dunes, in the brand colour. */
  wallpaper_url: z.string().describe("image").optional().catch(undefined),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شتدوّر؟", en: "What are you after?", ku: "بەدوای چیدا دەگەڕێیت؟" },
  items: [],
  wallpaper_url: "",
};

/** How many products an open folder shows. */
const INSIDE = 6;
/** Fewer products than this do not fill folders. */
const ENOUGH = 8;

const PHOTOS = "/example-products/looks/t2_volt";
const DUNES: Wallpaper = { tall: `${PHOTOS}/wallpaper.webp`, wide: `${PHOTOS}/wallpaper-wide.webp`, own: false };

function productsInShop(ctx: SectionRenderContext): number {
  return Math.max(ctx.products.length, new Set(Object.values(ctx.category_product_ids ?? {}).flat()).size);
}

function toGood(p: Product, locale: LocaleCode): FolderGood {
  const { name, href, soldOut } = cardFacts(p);
  return { id: p.id, name, href, soldOut, image: p.image_url || null, ...formatPriceParts(p.price, locale) };
}

function toFolder(door: Door, ctx: SectionRenderContext): Folder {
  const goods = door.category ? goodsBehind(door.category, ctx, INSIDE) : [];
  return {
    key: door.key,
    label: door.label,
    field: door.field,
    href: door.href,
    photo: door.chosen || goods.length === 0 ? door.image : null,
    goods: goods.map((p) => toGood(p, ctx.runtime.locale)),
    count: door.count ?? 0,
  };
}

function BentoLinks({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const doors = resolveDoors(props.items, ctx);
  if (doors.length < 2 || (productsInShop(ctx) < ENOUGH && !doors.some((d) => d.chosen))) return null;
  const own = props.wallpaper_url?.trim();
  return (
    <>
      <Paint look="volt" css={VOLT_PARTS} />
      <Folders
        folders={doors.map((d) => toFolder(d, ctx))}
        heading={resolveI18n(props.heading_i18n, locale).trim()}
        wallpaper={own ? { tall: own, wide: "", own: true } : DUNES}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "bento_links",
  category: "products",
  name: { en: "Categories on a phone's home screen", ar: "التصنيفات مثل شاشة الموبايل" },
  description: {
    en: "Every category is a folder with its own products in it. A tap opens it on the spot.",
    ar: "كل تصنيف فولدر وبيه صور منتجاته، والضغطة تفتحه بمكانه.",
  },
  showsWhen: { en: "Needs 8 products in 2 categories or more.", ar: "يحتاج 8 منتجات بتصنيفين أو أكثر.", at: "categories" },
  thumbnail: "/sections/bento_links.svg",
  valid_on: ["home", "category", "search"],
  schema,
  defaultProps,
  picks: openedPicks(INSIDE),
  render: BentoLinks,
};

registerSection(definition);
export default definition;
