// =====================================================================
// Section — market_aisles
// =====================================================================
// Every category is a room of one colour: its goods photographed on that
// colour, its name large above them and what it sells in a row below. The
// rooms are as tall as the screen and each slides over the last as the
// page moves. A photo is used only for a category its words name; one
// without a photo gets its products larger instead.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { chromeString } from "../../../helpers/chrome-strings";
import { MaterialIcon } from "../../../helpers/primitives";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { aislesOf } from "./aisles";
import { SellaCard } from "./card";
import { SELLA_CARD_CSS } from "./card.styles";
import { AISLES_CSS } from "./market-aisles.styles";

const schema = z.object({
  /** How many categories at most. */
  aisles: z.number().int().min(1).max(12),
  /** How many products in each. */
  per_shelf: z.number().int().min(2).max(16),
  scenes: z
    .array(
      z.object({
        /** The categories this photo is for, with commas between. */
        match: z.string(),
        image_url: z.string().describe("image"),
        /** The colour the photo stands on. */
        tone: z.string().describe("color"),
        text: z.enum(["light", "dark"]),
      }),
    )
    .max(12),
});

export type Props = z.infer<typeof schema>;

const photo = (name: string) => `/example-products/looks/t4_sella/aisle-${name}.webp`;

const defaultProps: Props = {
  aisles: 6,
  per_shelf: 8,
  scenes: [
    { match: "خضرة، خضروات، خضار، فواكه، فاكهة، vegetables, fruit, سەوزە، میوە", image_url: photo("fresh"), tone: "#f23a12", text: "light" },
    { match: "ألبان، حليب، أجبان، بيض، dairy, milk, eggs, شیر، هێلکە", image_url: photo("dairy"), tone: "#a3c8e2", text: "dark" },
    { match: "خبز، صمون، معجنات، مخبز، bread, bakery, نان", image_url: photo("bread"), tone: "#b45c17", text: "light" },
    { match: "مؤونة، بقوليات، حبوب، بهارات، pantry, grains, بەقاڵی", image_url: photo("pantry"), tone: "#ffb30a", text: "dark" },
    { match: "مشروبات، عصائر، عصير، drinks, juice, خواردنەوە", image_url: photo("drinks"), tone: "#d32a59", text: "light" },
    { match: "منظفات، تنظيف، cleaning, پاککەرەوە", image_url: photo("cleaning"), tone: "#ac86da", text: "dark" },
  ],
};

function MarketAislesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const aisles = aislesOf(ctx, props.scenes, { most: props.aisles, perAisle: props.per_shelf });
  if (aisles.length === 0) return null;
  const rtl = readsRtl(locale);
  return (
    <section className={cn("t4ai", rtl && "[direction:rtl]")} data-rtl={rtl || undefined}>
      <LookStyle id="sella-card" css={SELLA_CARD_CSS} />
      <LookStyle id="aisles" css={AISLES_CSS} />
      {aisles.map(({ key, name, href, products, scene }) => (
        <div
          key={key}
          className={cn("t4ai-room", !scene && "t4ai-plain")}
          data-text={scene?.text}
          style={scene ? ({ "--tone": scene.tone } as CSSProperties) : undefined}
        >
          {scene && (
            <div className="t4ai-photo">
              <Photo src={scene.image_url} alt="" sizes="(max-width: 899px) 118vw, 56vw" />
            </div>
          )}
          <div className="t4ai-goods">
            <StoreLink href={href} className="t4ai-name">
              {name && <h2>{name}</h2>}
              <span>
                {chromeString("see_all", locale)}
                <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
              </span>
            </StoreLink>
            <div className="t4ai-row">
              {products.map((product, index) => (
                <SellaCard key={product.id} product={product} index={index} locale={locale} priority={false} />
              ))}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "market_aisles",
  category: "products",
  name: { en: "Aisles in colour", ar: "أقسام بالألوان" },
  description: {
    en: "Each category fills the screen in one colour, with its photo, its name and a row of its products.",
    ar: "كل قسم يملي الشاشة بلون واحد، بيه صورته واسمه وصف من منتجاته.",
  },
  thumbnail: "/sections/market_aisles.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: MarketAislesRender,
};

registerSection(definition);
export default definition;
