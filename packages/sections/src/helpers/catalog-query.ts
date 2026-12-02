"use client";

// =====================================================================
// catalog-query — the page's one search text
// =====================================================================
// The sticky search bar (`search_bar_live`) sits at the top of the page and
// the catalogue grid sits further down, in another section. This store is
// the line between them: the bar writes what the shopper types, a grid in
// `queryFromPage` mode reads it. Not persisted: a search belongs to one
// visit of one page, and the grid already mirrors it into `?q=` so a
// reload or a back button brings it back.
// =====================================================================

import { create } from "zustand";

interface CatalogQueryState {
  query: string;
  setQuery: (query: string) => void;
}

export const useCatalogQuery = create<CatalogQueryState>()((set) => ({
  query: "",
  setQuery: (query) => set({ query }),
}));

/** The element a page-level catalogue grid marks itself with, so the bar
 *  can scroll the results into view as the shopper starts typing. */
export const CATALOG_GRID_SELECTOR = "[data-catalog-grid]";
