// What a laptop is bought for, and which of the shop's products say so. The
// merchant can put products in a folder himself; a folder with nothing in it
// is not on the desktop. A shop whose names say none of this gets its own
// categories as folders instead.

import { resolveI18n, type I18nString } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { categoryName } from "../../t4/shell/category-name";
import { chooseProducts, slim, type SlimProduct } from "../../t3/shared";
import { say } from "../say";
import { findFor } from "../../t6/find";

export const KINDS = ["study", "work", "design", "games", "other"] as const;
export type FolderKind = (typeof KINDS)[number];

const WORDS: Record<FolderKind, readonly string[]> = {
  study: ["للطلاب", "للدراسة", "طالب", "دراسة", "جامعة", "student", "school", "chromebook"],
  work: ["للشغل", "شغل", "للأعمال", "أعمال", "مكتبي", "business", "office", "thinkpad", "latitude", "elitebook", "probook", "vostro", "expertbook", "surface"],
  design: ["للتصميم", "تصميم", "مونتاج", "ماك بوك", "macbook", "creator", "studio", "oled", "xps", "zenbook"],
  games: ["ألعاب", "للألعاب", "كيمنك", "گيمنگ", "قيمنق", "gaming", "game", "rtx", "gtx", "rog", "tuf", "legion", "loq", "predator", "nitro", "victus", "omen", "alienware"],
  other: [],
};

export interface Folder {
  kind: FolderKind;
  label: string;
  products: SlimProduct[];
}

/** One row in the window. */
const IN_FOLDER = 8;
const ON_DESKTOP = 4;

export function foldersOf(folders: readonly { kind: FolderKind; label_i18n: I18nString; product_ids: string[] }[], ctx: SectionRenderContext): Folder[] {
  const locale = ctx.runtime.locale;
  const named = folders
    .map((f) => {
      const found = findFor(ctx, { ids: f.product_ids, words: [...WORDS[f.kind], ...Object.values(f.label_i18n)], limit: IN_FOLDER, least: 1 });
      return { kind: f.kind, label: resolveI18n(f.label_i18n, locale), products: found.sure ? found.products.map(slim) : [] };
    })
    .filter((f) => f.products.length > 0);
  if (named.length > 1) return named;

  const inShop = new Map(chooseProducts([], ctx, ctx.products.length).map((p) => [p.id, p]));
  const byCategory = ctx.categories
    .map((c) => ({
      kind: "other" as const,
      label: categoryName(c, locale),
      products: (ctx.category_product_ids?.[c.id] ?? []).flatMap((id) => inShop.get(id) ?? []).slice(0, IN_FOLDER).map(slim),
    }))
    .filter((f) => f.products.length > 0)
    .slice(0, ON_DESKTOP);
  if (byCategory.length > 1) return byCategory;

  const all = [...inShop.values()].slice(0, IN_FOLDER).map(slim);
  return all.length > 0 ? [...named, { kind: "other", label: say(locale, "كل المنتجات", "Everything", "هەموو بەرهەمەکان"), products: all }] : [];
}
