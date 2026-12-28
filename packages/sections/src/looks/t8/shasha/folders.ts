// What a laptop is bought for, and which of the shop's products say so. The
// merchant can put products in a folder himself; a folder with nothing in it
// is not on the desktop. A shop whose names say none of this gets its own
// categories as folders instead.

import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { pickedProducts } from "../../../helpers/picked-products";
import type { Product } from "../../../types";
import { categoryName } from "../../t4/shell/category-name";
import { chooseProducts, slim, type SlimProduct } from "../../t3/shared";
import { findNamed, named, type Says } from "../find";
import { say } from "../say";

export const KINDS = ["study", "work", "design", "games", "other"] as const;
export type FolderKind = (typeof KINDS)[number];

/** What each is called until the shop calls it something else. */
export const NAMES: Record<FolderKind, I18nString> = {
  study: { ar: "دراسة", en: "Study", ku: "خوێندن" },
  work: { ar: "شغل", en: "Work", ku: "کار" },
  design: { ar: "تصميم", en: "Design", ku: "دیزاین" },
  games: { ar: "ألعاب", en: "Games", ku: "یاری" },
  other: {},
};

const SAYS: Record<FolderKind, Says> = {
  study: named("طالب", "طلاب", "دراسة", "جامعة", "مدرسة", "student", "school", "chromebook", "خوێندکار", "قوتابی"),
  work: named("شغل", "اعمال", "مكتب", "business", "office", "thinkpad", "latitude", "elitebook", "probook", "vostro", "expertbook", "surface", "workstation", "zbook"),
  design: named("تصميم", "مصمم", "مونتاج", "ماك بوك", "macbook", "creator", "proart", "xps", "zenbook"),
  games: named("العاب", "كيمنك", "گيمنگ", "قيمنق", "جيمنج", "gaming", "game", "rtx", "gtx", "rog", "tuf", "legion", "loq", "predator", "nitro", "victus", "omen", "alienware", "یاری"),
  other: () => false,
};

export interface Folder {
  kind: FolderKind;
  label: string;
  products: SlimProduct[];
}

/** One row in the window. */
const IN_FOLDER = 8;
const ON_DESKTOP = 4;
/** What costs less than this part of a folder's dearest goes with a laptop. */
const SMALL = 1 / 4;

/** A gaming mouse is called gaming too: the laptops of a folder come first. */
function laptopsFirst(products: readonly Product[]): Product[] {
  const dearest = Math.max(...products.map((p) => p.price));
  const small = products.filter((p) => p.price < dearest * SMALL);
  return [...products.filter((p) => !small.includes(p)), ...small];
}

interface Own {
  kind: FolderKind;
  label_i18n: I18nString;
  product_ids: string[];
}

function productsIn({ kind, label_i18n, product_ids }: Own, ctx: SectionRenderContext): Product[] {
  const picked = pickedProducts(product_ids, ctx);
  if (picked.length > 0) return picked;
  // A folder the shop gave another name holds what is called that.
  const given = Object.entries(label_i18n).flatMap(([l, word]) => (word === NAMES[kind][l as LocaleCode] ? [] : word));
  const called = findNamed(ctx, [], named(...given));
  return laptopsFirst(called.length > 0 ? called : findNamed(ctx, [], SAYS[kind]));
}

export function foldersOf(folders: readonly Own[], ctx: SectionRenderContext): Folder[] {
  const locale = ctx.runtime.locale;
  const byKind = folders
    // One just added in the editor waits for its name, or for products.
    .filter((f) => f.product_ids.length > 0 || resolveI18n(f.label_i18n, locale) !== "")
    .map((f) => ({ kind: f.kind, label: resolveI18n(f.label_i18n, locale) || resolveI18n(NAMES[f.kind], locale), products: productsIn(f, ctx).slice(0, IN_FOLDER).map(slim) }))
    .filter((f) => f.products.length > 0);
  if (byKind.length > 1) return byKind;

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
  return all.length > 0 ? [...byKind, { kind: "other", label: say(locale, "كل المنتجات", "Everything", "هەموو بەرهەمەکان"), products: all }] : [];
}
