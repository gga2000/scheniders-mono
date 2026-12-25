import {
  pieceSizeLine,
  resolveI18n,
  type FilledPart,
  type LocaleCode,
} from "@scheniders/shared";
import type { Product } from "../../../types";
import { attributeValueText } from "../../../helpers/key-spec";
import { t4String } from "./strings";

/** What the shop wrote about one product, ready to be laid out: every look
 *  draws the same words its own way. Nothing here is written for the shop. */
export interface ProductStory {
  /** A short opening that can be set large; empty when the text is long. */
  lead: string;
  paragraphs: string[];
  features: { title: string; body: string; image: string | null }[];
  facts: { name: string; value: string }[];
  parts: FilledPart[];
}

/** Up to here an opening paragraph still reads well as a headline. */
const LEAD_MAX = 190;

/** The description's paragraphs, without the tags an import may have left. */
export function storyParagraphs(description: string | null | undefined): string[] {
  return (description ?? "")
    .replace(/<\s*(?:br|\/p|\/li|\/div)\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function productStory(product: Product, locale: LocaleCode): ProductStory | null {
  const text = storyParagraphs(product.description);
  const short = text.length > 0 && text[0].length <= LEAD_MAX;
  const features = (product.feature_cards ?? [])
    .map((f) => ({ title: f.title.trim(), body: f.body.trim(), image: f.image_url || null }))
    .filter((f) => f.title || f.body);
  const facts = [
    ...(product.dimensions ? [{ name: t4String("size", locale), value: pieceSizeLine(product.dimensions, locale) }] : []),
    ...(product.attributes ?? []).flatMap((a) => {
      const name = resolveI18n(a.def.name_i18n, locale).trim();
      const value = attributeValueText(a, locale);
      return name && value && name !== value ? [{ name, value }] : [];
    }),
  ];
  const parts = product.page_parts ?? [];
  if (text.length + features.length + facts.length + parts.length === 0) return null;
  return {
    lead: short ? text[0] : "",
    paragraphs: short ? text.slice(1) : text,
    features,
    facts,
    parts,
  };
}
