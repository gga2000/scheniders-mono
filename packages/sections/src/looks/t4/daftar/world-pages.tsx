// =====================================================================
// Section — world_pages
// =====================================================================
// The shop as one big pop-up book. Each category is two facing pages of one
// colour: a world cut from paper with the category's name in its sky, and
// the category's products. Scrolling turns the page to the next one.
//
// Real only: the categories, names and products are the shop's own. A
// category gets the world its name asks for, or the next free one.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { chromeString } from "../../../helpers/chrome-strings";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { DaftarCard } from "./card";
import { DAFTAR_CARD_CSS } from "./card.styles";
import { WorldName } from "./world-name";
import { WorldPagesClient } from "./world-pages.lazy";
import { WORLD_PAGES_CSS } from "./world-pages.styles";
import { WORLDS, worldsOf } from "./worlds";

/** A page holds two products on a phone and four on a computer. */
const PER_PAGE = 4;

const schema = z.object({
  /** How many categories at most. */
  aisles: z.number().int().min(1).max(8),
  scenes: z
    .array(
      z.object({
        /** The categories this world is for, with commas between. */
        match: z.string(),
        image_url: z.string().describe("image"),
        /** The colour of its page. */
        tone: z.string().describe("color"),
        text: z.enum(["light", "dark"]),
      }),
    )
    .max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { aisles: 5, scenes: WORLDS };

function WorldPagesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const worlds = worldsOf(ctx, props.scenes, { most: props.aisles, perPage: PER_PAGE });
  if (worlds.length === 0) return null;
  const rtl = readsRtl(locale);
  const spreads = worlds.map(({ key, name, href, products, scene }) => {
    const page = {
      "data-text": scene?.text ?? "light",
      style: scene ? ({ "--tone": scene.tone } as CSSProperties) : undefined,
    };
    return {
      key,
      world: (
        <div className="t4wp-page t4wp-world" {...page}>
          {scene?.image_url && <Photo src={scene.image_url} alt="" sizes="(orientation: portrait) 100vw, 60vw" />}
          <WorldName as="h2" name={name} />
        </div>
      ),
      goods: (
        <div className="t4wp-page t4wp-goods" {...page}>
          <div className="t4wp-row" data-count={products.length}>
            {products.map((product, index) => (
              <DaftarCard key={product.id} product={product} index={index} locale={locale} priority={false} />
            ))}
          </div>
          <StoreLink href={href} className="t4wp-all">
            {chromeString("see_all", locale)}
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
          </StoreLink>
        </div>
      ),
    };
  });
  return (
    <section
      className={cn("t4wp", rtl && "[direction:rtl]")}
      data-rtl={rtl || undefined}
      style={{ "--n": spreads.length } as CSSProperties}
    >
      <LookStyle id="daftar-card" css={DAFTAR_CARD_CSS} />
      <LookStyle id="world-pages" css={WORLD_PAGES_CSS} />
      <WorldPagesClient spreads={spreads} />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "world_pages",
  category: "products",
  name: { en: "A book of worlds", ar: "كتاب الدنيات" },
  description: {
    en: "Each category is two pages of a pop-up book in its own colour; scrolling turns the page.",
    ar: "كل تصنيف صفحتين من كتاب مجسّم بلونه، وكلما ينزل الزبون تنقلب الصفحة.",
  },
  showsWhen: { en: "Needs a category with products in it.", ar: "يحتاج تصنيف بيه منتجات.", at: "categories" },
  thumbnail: "/sections/world_pages.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: WorldPagesRender,
};

registerSection(definition);
export default definition;
