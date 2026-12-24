import type { StockedCategory } from "../shell/stocked-categories";

/** The categories as chapters, with at most `perChapter` products each and
 *  `lines` lines in all, a chapter's name being one: a page holds no more. */
export function chaptersOf<T extends Pick<StockedCategory, "products">>(groups: T[], { perChapter, lines }: { perChapter: number; lines: number }): T[] {
  const page: T[] = [];
  let left = lines;
  for (const group of groups) {
    const room = Math.min(perChapter, left - 1);
    if (room < 1) break;
    const products = group.products.slice(0, room);
    page.push({ ...group, products });
    left -= products.length + 1;
  }
  return page;
}
