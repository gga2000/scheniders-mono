"use client";

import { useEffect, useRef, useState } from "react";
import type { SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { pagePicks, type Product, type ShopShelves } from "@scheniders/sections";

/**
 * The products the merchant has just picked in the store editor. The canvas
 * loads what the store's own page does, so a pick outside it is asked for,
 * once, and shows the moment it is made instead of after a reload.
 */
export function useEditorPicks({
  url,
  sections,
  commerce,
  shelves,
  loaded,
}: {
  /** Where the canvas reads products (/api/preview-products); the picks are
   *  added to it. */
  url: string;
  sections: readonly SectionInstance[];
  /** The shop's settings: the free gift is picked there. */
  commerce?: StoreConfigV2["commerce"] | null;
  /** The shop's categories: a section may open them on the page. */
  shelves?: ShopShelves;
  /** What the canvas opened with. */
  loaded: readonly Product[];
}): Product[] {
  const [found, setFound] = useState<Product[]>([]);
  const asked = useRef<ReadonlySet<string>>(new Set());
  const here = new Set([...loaded, ...found].flatMap((p) => [p.id, p.slug]));
  const missing = JSON.stringify(pagePicks(sections, commerce, shelves).filter((key) => !here.has(key)));

  useEffect(() => {
    const keys = (JSON.parse(missing) as string[]).filter((key) => !asked.current.has(key));
    if (keys.length === 0) return;
    asked.current = new Set([...asked.current, ...keys]);
    fetch(`${url}&${new URLSearchParams(keys.map((key) => ["key", key]))}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { products } = (await res.json()) as { products: Product[] };
        setFound((before) => [...before, ...products]);
      })
      .catch((error: unknown) => {
        // Asked for again with the next change; until then the editor says
        // that the section is not showing.
        console.error("[editor picks]", error);
        asked.current = new Set([...asked.current].filter((key) => !keys.includes(key)));
      });
  }, [missing, url]);

  return found;
}
