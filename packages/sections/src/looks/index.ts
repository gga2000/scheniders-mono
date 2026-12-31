// How every look draws, joined (see ./types). A look's parts are found by the
// `look_id` its template writes on the header, the footer, the grids and the
// order pages. The sections the looks bring are joined in ./sections.

import type { ComponentType } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { Voice } from "@scheniders/shared/voice";
import type { LinePhotoSizes, LookFooterProps, LookGrid, LookHeaderProps, LookPack, OrderScene } from "./types";
import { boxesLook } from "./t1/boxes";
import { lapisLook } from "./t1/lapis";
import { outfitLook } from "./t1/outfit";
import { railLook } from "./t1/rail";
import { trackLook } from "./t1/track";
import { t2Looks } from "./t2";
import { t3Looks } from "./t3";
import { t4Looks } from "./t4";
import { t5Looks } from "./t5";
import { t6Looks } from "./t6";
import { t7Looks } from "./t7";
import { t9Looks } from "./t9";

export const PACKS: readonly LookPack[] = [outfitLook, boxesLook, lapisLook, railLook, trackLook, t2Looks, t3Looks, t4Looks, t5Looks, t6Looks, t7Looks, t9Looks];

function pick<T>(id: string | undefined, of: (pack: LookPack) => Record<string, T> | undefined): T | null {
  if (!id) return null;
  for (const pack of PACKS) {
    const table = of(pack);
    if (table && Object.hasOwn(table, id)) return table[id] ?? null;
  }
  return null;
}

export const lookGrid = (id: string | undefined): LookGrid | null => pick(id, (p) => p.grids);
export const lookHeader = (id: string | undefined): ComponentType<LookHeaderProps> | null => pick(id, (p) => p.headers);
export const lookFooter = (id: string | undefined): ComponentType<LookFooterProps> | null => pick(id, (p) => p.footers);
export const lookOrders = (id: string | undefined): ComponentType<{ cards?: boolean }> | null => pick(id, (p) => p.orders);
export const lookScene = (page: OrderScene, id: string | undefined): ComponentType<{ locale: LocaleCode }> | null => pick(id, (p) => p.scenes?.[page]);
export const lookLinePhotos = (id: string | undefined): LinePhotoSizes | undefined => pick(id, (p) => p.linePhotos) ?? undefined;
export const lookTitleShape = (page: OrderScene, id: string | undefined): number | undefined => pick(id, (p) => p.titleShapes?.[page]) ?? undefined;
/** The voice of the look on this header, for its Arabic. `base`: the header as the store keeps it. */
export const storeVoice = (base: Record<string, unknown> | undefined, locale: LocaleCode): Voice | undefined =>
  (locale === "ar" && typeof base?.look_id === "string" ? pick(base.look_id, (p) => p.voices) : null) ?? undefined;
/** How many categories the look's menu lists; nothing when it says no more than the plain one. */
export const menuCategories = (id: string | undefined): number | null => pick(id, (p) => p.menuCategories);

/** The home page's first block runs up behind this header. `base`: the header
 *  as the store keeps it. `shown`: the types of the sections the page shows,
 *  in order; a look's header lies only on the look's own opening. */
export function headerOverHero(base: Record<string, unknown> | undefined, shown: readonly string[] | undefined): boolean {
  if (typeof base?.look_id === "string" && lookHeader(base.look_id)) {
    const first = shown?.[0];
    return first !== undefined && [pick(base.look_id, (p) => p.headerOverHero) ?? []].flat(2).includes(first);
  }
  return base?.layout === "floating_pill" && base.surface === "overlay";
}
