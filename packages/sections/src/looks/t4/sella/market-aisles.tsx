// =====================================================================
// Section — market_aisles
// =====================================================================
// Every category is a room of one colour: its goods photographed on that
// colour, its name large above them and what it sells in a row below. The
// rooms are as tall as the screen and each slides over the last as the
// page moves. A photo is used once, for a category its words name; one
// without a photo gets a wall of its own colour and its products larger.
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
import { Title } from "../shell/title";
import { aislesOf } from "./aisles";
import { SellaCard } from "./card";
import { SELLA_CARD_CSS } from "./card.styles";
import { AISLES_CSS } from "./market-aisles.styles";
import { SCENES } from "./scenes";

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
        /** The same goods for a computer: at one side, the other left empty. */
        wide_image_url: z.string().describe("image").optional(),
        /** The colour the photo stands on. */
        tone: z.string().describe("color"),
        text: z.enum(["light", "dark"]),
      }),
    )
    .max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  aisles: 6,
  per_shelf: 8,
  scenes: SCENES,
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
      {aisles.map(({ key, name, href, products, scene, wall }) => (
        <div
          key={key}
          className={cn("t4ai-room", !scene && "t4ai-plain", scene?.wide_image_url && "t4ai-full")}
          data-text={wall?.text}
          style={wall ? ({ "--tone": wall.tone } as CSSProperties) : undefined}
        >
          {scene && (
            <div className="t4ai-photo">
              <Photo src={scene.image_url} alt="" sizes="(max-width: 899px) 118vw, 56vw" className="t4ai-tall object-cover" />
              {scene.wide_image_url && <Photo src={scene.wide_image_url} alt="" sizes="100vw" className="t4ai-wide object-cover" />}
            </div>
          )}
          <div className="t4ai-goods">
            <StoreLink href={href} className="t4ai-name">
              <Title text={name} />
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
  name: { en: "Aisles in colour", ar: "تصنيفات بالألوان" },
  description: {
    en: "Each category fills the screen in one colour, with its photo, its name and a row of its products.",
    ar: "كل تصنيف يملي الشاشة بلون واحد، بيه صورته واسمه وصف من منتجاته.",
  },
  showsWhen: { en: "Needs a category with products in it.", ar: "يحتاج تصنيف بيه منتجات.", at: "categories" },
  thumbnail: "/sections/market_aisles.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: MarketAislesRender,
};

registerSection(definition);
export default definition;
