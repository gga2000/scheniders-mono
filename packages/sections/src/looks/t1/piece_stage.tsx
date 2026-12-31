// =====================================================================
// Section — piece_stage
// =====================================================================
// The top of a product page in one piece: the photos as large as the screen
// allows, the colours and sizes to pick from, and one bar with the price and
// the button that never leaves. What the shop wrote about the piece stands
// between the photos as one more picture.
//
// Real only: a size or a colour is offered when a variant in stock has it,
// the size guide and the line about the model are the shop's own fields, and
// a product without them shows neither. The answers about payment, delivery
// and returns open beside the price; one the merchant left empty is written
// from the shop's settings. Every look draws it in its own room.
// =====================================================================

import type { ComponentType, CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";
import { speaker } from "@scheniders/shared/voice";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { shownPanels, type ShownPanel } from "../../helpers/faq-items";
import { attributeValueText } from "../../helpers/key-spec";
import { pinsOwnBuyBar } from "../../helpers/own-buy-bar";
import { PagePartsBlock } from "../../helpers/page-parts-block";
import { promiseSettingsOf } from "../../helpers/promise-settings";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { productAxes } from "../../helpers/variant-axes";
import { resolveTenantWhatsapp } from "../../helpers/whatsapp";
import type { Product } from "../../types";
import { productStory, type ProductStory } from "../t4/shell/product-story";
import { BoxesStyle } from "./boxes/skin";
import { isCutOut } from "./cutout";
import { LapisStyle } from "./lapis/skin";
import { OutfitStyle } from "./outfit/skin";
import { productPhotos } from "./photos";
import { toPiece } from "./piece";
import { StagePanel, StagePhotos } from "./piece_stage.lazy";
import type { Hangs, PosterLines, SizeLine } from "./piece_stage.client";
import { RailStyle } from "./rail/skin";
import { STAGE_CSS } from "./stage.css";
import { stated } from "./stated";
import { TrackStyle } from "./track/skin";
import { kitWord } from "./words";

const SCENES = ["outfit", "boxes", "lapis", "rail", "track"] as const;

interface Room {
  Style: ComponentType;
  /** The piece's name in large type on a computer. */
  poster: PosterLines;
  /** An ordinary first photo stands in the room too, as a print. */
  posed: boolean;
  /** Details that stand beside the price, in the shop's own words. */
  beside?: readonly string[];
  /** The gold magnifying glass lies on the photos. */
  glass?: boolean;
  /** Every photo hangs from the look's rail, or in its goal. */
  hangs?: Hangs;
  /** The title beside the photos is as large as its box allows: the letters
   *  in one line of it. */
  sign?: number;
  /** The shop speaks to women. */
  her?: boolean;
  /** Its terms (payment, delivery, returns) are written out under its words
   *  about the piece, instead of each behind a press beside the price. */
  told?: boolean;
}

/** The look whose room the piece stands in. */
const ROOMS: Record<(typeof SCENES)[number], Room> = {
  outfit: { Style: OutfitStyle, poster: [5, 3], posed: false },
  boxes: { Style: BoxesStyle, poster: [14, 2], posed: true },
  lapis: { Style: LapisStyle, poster: [8, 3, 16], posed: true, beside: ["karat", "metal", "weight", "stone"], glass: true, sign: 9, told: true },
  rail: { Style: RailStyle, poster: [10, 3, 22], posed: true, beside: ["material"], hangs: "rail", sign: 10, her: true },
  track: { Style: TrackStyle, poster: [7, 3, 16], posed: true, hangs: "goal", sign: 9 },
};

const schema = z.object({
  scene: z.enum(SCENES),
  add_label_i18n: i18nStringOptional,
  /** "3 left" shows at this many or fewer; 0 never shows it. */
  low_stock_threshold: z.number().int().min(0).max(99),
  show_whatsapp: z.boolean(),
  /** The rows beside the price, each opening its answer. */
  items: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringSchema })).max(6),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  scene: "outfit",
  add_label_i18n: { ar: "ضيفها للسلة", en: "Add to the bag", ku: "بیخە سەبەتەوە" },
  low_stock_threshold: 3,
  show_whatsapp: true,
  items: [
    { title_i18n: { ar: "التوصيل", en: "Delivery" }, body_i18n: {} },
    { title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" }, body_i18n: {} },
  ],
};

/** The fields that help choose a size stand beside the sizes. */
const SIZE_GUIDE = "size_chart";
const MODEL_WEARS = "model_wears";

/** The shop's size guide, one line for each size. It is either text, a size
 *  to a line ("M: الصدر 100"), or the clothing trade's measures, each a list
 *  in the order of the sizes. */
function sizeLines(a: ResolvedProductAttribute | undefined, sizes: string[], locale: LocaleCode): SizeLine[] {
  if (a?.kind === "text") {
    return resolveI18n(a.value, locale)
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [, size, value] = /^([^:]{1,14}):\s*(.+)$/.exec(line) ?? /^(\S{1,6})\s+-\s+(.+)$/.exec(line) ?? [];
        return size && value ? { size: size.trim(), value } : { size: "", value: line };
      });
  }
  if (a?.kind !== "group_list") return [];
  const measures = a.def.group_keys.flatMap((g) => (a.value[g.key] ? [{ name: resolveI18n(g.label_i18n, locale), values: a.value[g.key] }] : []));
  // A measure for every size lines up with them; any other list reads as written.
  if (sizes.length > 0 && measures.every((m) => m.values.length === sizes.length)) {
    return sizes.map((size, i) => ({ size, value: measures.map((m) => `${m.name} ${m.values[i]}`).join("، ") }));
  }
  return measures.map((m) => ({ size: "", value: `${m.name}: ${m.values.join("، ")}` }));
}

/** What the shop wrote about the piece that is not already beside the price. */
function wordsFor(product: Product, beside: readonly string[], locale: LocaleCode): ProductStory | null {
  const shown = [SIZE_GUIDE, MODEL_WEARS, ...beside];
  const attributes = product.attributes?.filter((a) => !shown.includes(a.def.key));
  const story = productStory({ ...product, attributes }, locale);
  if (!story) return null;
  const said = product.short_description?.trim();
  const words = { ...story, lead: story.lead === said ? "" : story.lead, paragraphs: story.paragraphs.filter((p) => p !== said) };
  const silent = !words.lead && words.paragraphs.length + words.features.length + words.facts.length + words.parts.length === 0;
  return silent ? null : words;
}

/** An answer longer than this (letters) stands under its name, not beside it. */
const LONG = 170;

function StageWords({ title, words, terms, locale }: { title: string | null | undefined; words: ProductStory | null; terms: ShownPanel[]; locale: LocaleCode }) {
  const { lead, paragraphs = [], features = [], facts = [], parts = [] } = words ?? {};
  return (
    <div className="t1s-words">
      <h2 className={title ? "font-bk-display" : "sr-only"}>{title || kitWord("about", locale)}</h2>
      {lead && <p className="t1s-lead">{lead}</p>}
      {paragraphs.map((text, i) => (
        <p key={i} className="t1s-text">
          {text}
        </p>
      ))}
      {features.length + facts.length + terms.length > 0 && (
        <dl className="t1s-facts">
          {features.map((f, i) => (
            <div key={i} data-note data-long={f.body.length > LONG || undefined}>
              <dt>{f.title}</dt>
              <dd>{f.body}</dd>
            </div>
          ))}
          {facts.map((f) => (
            <div key={f.name}>
              <dt>{f.name}</dt>
              <dd>
                <bdi>{f.value}</bdi>
              </dd>
            </div>
          ))}
          {terms.map((t) => (
            <div key={t.i} data-note data-term data-long={t.body.text.length > LONG || undefined}>
              <dt data-i18n-field={`items[${t.i}].title_i18n`}>{t.title}</dt>
              <dd data-i18n-field={t.body.own ? `items[${t.i}].body_i18n` : undefined}>{t.body.text}</dd>
            </div>
          ))}
        </dl>
      )}
      {parts.length > 0 && <PagePartsBlock parts={parts} locale={locale} look="express" />}
    </div>
  );
}

function PieceStage({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  if (!product) return null;
  const locale = ctx.runtime.locale;
  const photos = productPhotos(product);
  const { colour, size } = productAxes(product);
  const field = (key: string) => product.attributes?.find((a) => a.def.key === key);
  const wears = field(MODEL_WEARS);
  const wearsLine = wears ? attributeValueText(wears, locale) : "";
  const { Style, poster, posed, beside = [], glass, hangs, sign, her, told } = ROOMS[props.scene];
  const words = wordsFor(product, beside, locale);
  const notes = shownPanels(props.items, promiseSettingsOf(ctx.tenant), locale, speaker(ctx.voice));
  const terms = told ? notes : [];
  const hasWords = words !== null || terms.length > 0;
  return (
    <section
      data-piece-stage={props.scene}
      data-asks={colour || size || (product.variants?.length ?? 0) > 0 || undefined}
      // The picture carries the name in the look's large type, so the title beside the price is small.
      data-poster={posed || photos.length === 0 || isCutOut(photos[0]) || undefined}
      className={cn("t1s font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
      style={{ "--letters": Math.max(product.name.length, 1) } as CSSProperties}
    >
      <style href="bk-t1-stage" precedence="bk-sections">
        {STAGE_CSS}
      </style>
      <Style />
      <div className="t1s-side">
        <StagePhotos product={product} photos={photos} hasWords={hasWords} poster={poster} posed={posed} glass={glass} hangs={hangs} locale={locale} />
        {hasWords && <StageWords title={product.description_title} words={words} terms={terms} locale={locale} />}
      </div>
      <StagePanel
        product={product}
        piece={toPiece(product)}
        sign={sign}
        made={beside.map((key) => ({ key, text: stated(product, key, locale) })).filter((d) => d.text)}
        line={product.short_description?.trim() ?? ""}
        addLabel={resolveI18n(props.add_label_i18n, locale) || kitWord("add_one", locale, undefined, her)}
        lowStockThreshold={props.low_stock_threshold}
        sizeGuide={sizeLines(field(SIZE_GUIDE), size?.values.map((v) => v.label) ?? [], locale)}
        notes={told ? [] : notes}
        wears={wears && wearsLine ? `${resolveI18n(wears.def.name_i18n, locale)}: ${wearsLine}` : ""}
        whatsapp={(props.show_whatsapp && resolveTenantWhatsapp(ctx.tenant)) || ""}
        pinned={pinsOwnBuyBar(ctx.runtime)}
        her={her}
        locale={locale}
      />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "piece_stage",
  pinnedPart: true,
  category: "page",
  name: { en: "Product on its stage", ar: "القطعة على مسرحها" },
  description: {
    en: "The whole top of the product page: large photos, colours, sizes, the shop's words and one button that stays in reach.",
    ar: "كل بداية صفحة المنتج: صور كبيرة، الألوان والمقاسات، وصف القطعة، وزر واحد يبقى جوّه الإيد.",
  },
  thumbnail: "/sections/piece_stage.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: PieceStage,
  promiseFields: { "items[].body_i18n": { kind: "answer", question: "title_i18n" } },
};

registerSection(definition);
export default definition;
