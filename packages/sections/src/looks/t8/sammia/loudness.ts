// How loud people want it, from silence to the whole street, and which of
// the shop's products is that loud. The merchant can pick each one himself.

import { resolveI18n, type I18nString } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { slim, type SlimProduct } from "../../t3/shared";
import { findFor } from "../../t6/find";
import { LOUDEST } from "./booth";

export const KINDS = ["quiet", "alone", "room", "crowd", "street"] as const;
export type LoudKind = (typeof KINDS)[number];

const WORDS: Record<LoudKind, readonly string[]> = {
  quiet: ["عزل", "عازلة", "عازل", "نويز", "noise", "anc", "سماعة راس", "headphones", "headphone"],
  alone: ["سماعات أذن", "سماعة أذن", "ايربودز", "اير بودز", "ايربود", "سماعة سلك", "airpods", "earbuds", "buds", "earphones"],
  room: ["سبيكر", "ساوندبار", "ساوند بار", "مكبر", "speaker", "soundbar"],
  crowd: ["حفلات", "حفلة", "سبيكر كبير", "كاريوكي", "party", "partybox", "boombox", "karaoke"],
  street: ["سب ووفر", "سبوفر", "ووفر", "امبلي", "للسيارة", "subwoofer", "woofer", "amplifier", "car"],
};

export interface Band {
  word: string;
  product: SlimProduct | null;
}

export function bandsOf(bands: readonly { kind: LoudKind; word_i18n: I18nString; product_ids: string[] }[], ctx: SectionRenderContext): Band[] {
  const louder = [...WORDS.crowd, ...WORDS.street];
  return bands.map((b) => {
    const found = findFor(ctx, { ids: b.product_ids, words: WORDS[b.kind], not: b.kind === "room" ? louder : [], limit: 1, least: 1 });
    return { word: resolveI18n(b.word_i18n, ctx.runtime.locale), product: found.sure && found.products[0] ? slim(found.products[0]) : null };
  });
}

/** Silence has a word of its own; the other words share the ten steps. */
export const bandAt = (level: number, count: number) => Math.min(count - 1, Math.ceil((level * (count - 1)) / LOUDEST));
