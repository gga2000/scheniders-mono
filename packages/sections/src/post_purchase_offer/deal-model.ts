// The deal page's content, read from the offer the server sent: the price
// ladder, the product's own facts and note stages. Pure, so it is tested
// without a browser. Nothing is invented: a row with no data is left out.

import { resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";
import { libraryNotePhoto } from "../pdp_express/note-photos";
import { xs } from "../pdp_express/text";
import { STAGE_HINT } from "../pdp_express/scent-journey";
import type { Offer } from "./offer";

export interface LadderRow {
  key: "original" | "store" | "yours";
  amount: number;
  /** Bar length against the highest row, 0–100. */
  pct: number;
}

export interface DealFact {
  key: string;
  big: string;
  small: string;
}

export interface DealStage {
  key: string;
  label: string;
  hint: string | null;
  notes: Array<{ name: string; photo: string | null }>;
}

export interface DealView {
  /** What the shopper saves against the highest price shown. */
  save: number;
  ladder: LadderRow[];
  facts: DealFact[];
  /** The scent in one line (the product's `scent_lead` text), or null. */
  lead: string | null;
  stages: DealStage[];
}

/** The keys a deal page reads, by the names the perfume taxonomy uses. */
const FACT_RANGES = ["longevity", "sillage"] as const;
const SEASON_KEY = "season";
const LEAD_KEY = "scent_lead";

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function buildDealView(offer: Offer, locale: LocaleCode): DealView {
  const top = Math.max(offer.compare_at_price ?? 0, offer.base_price, offer.offer_price, 1);
  const pct = (n: number) => Math.round((n / top) * 100);
  const ladder: LadderRow[] = [];
  if (offer.compare_at_price && offer.compare_at_price > offer.base_price) {
    ladder.push({ key: "original", amount: offer.compare_at_price, pct: pct(offer.compare_at_price) });
  }
  ladder.push({ key: "store", amount: offer.base_price, pct: pct(offer.base_price) });
  ladder.push({ key: "yours", amount: offer.offer_price, pct: pct(offer.offer_price) });

  const attrs = offer.attributes ?? [];
  const byKey = new Map<string, ResolvedProductAttribute>(attrs.map((a) => [a.def.key, a]));

  const facts: DealFact[] = [];
  for (const key of FACT_RANGES) {
    const a = byKey.get(key);
    if (a?.kind !== "range") continue;
    facts.push({
      key,
      big: `${trimNumber(a.value)} / ${trimNumber(a.def.range_max)}`,
      small: resolveI18n(a.def.name_i18n, locale) || key,
    });
  }
  const season = byKey.get(SEASON_KEY);
  if (season?.kind === "enum") {
    facts.push({
      key: SEASON_KEY,
      big: resolveI18n(season.option.label_i18n, locale) || season.value,
      small: resolveI18n(season.def.name_i18n, locale) || SEASON_KEY,
    });
  }

  const leadAttr = byKey.get(LEAD_KEY);
  const lead = leadAttr?.kind === "text" ? resolveI18n(leadAttr.value, locale).trim() || null : null;

  const pyramid = attrs.find((a): a is Extract<ResolvedProductAttribute, { kind: "group_list" }> => a.kind === "group_list");
  const stages: DealStage[] = pyramid
    ? pyramid.def.group_keys.flatMap((g) => {
        const notes = pyramid.value[g.key] ?? [];
        if (notes.length === 0) return [];
        const hintKey = STAGE_HINT.get(g.key);
        return [
          {
            key: g.key,
            label: resolveI18n(g.label_i18n, locale) || g.key,
            hint: hintKey ? xs(hintKey, locale) : null,
            notes: notes.map((name) => ({ name, photo: libraryNotePhoto(name) })),
          },
        ];
      })
    : [];

  return {
    save: Math.max(0, (offer.compare_at_price ?? offer.base_price) - offer.offer_price),
    ladder,
    facts,
    lead,
    stages,
  };
}

/** mm:ss left until `deadline`, never negative. */
export function clockText(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
