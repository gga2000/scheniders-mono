"use client";

import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { useGroupStore, type ServedGroup } from "./store";
import { GroupWatchRender } from "./watch.lazy";

export interface GroupLayerProps {
  /** The basket this phone's cookie names, as the server read it while it drew the page. */
  served: ServedGroup | null;
  tenantId: string;
  locale: LocaleCode;
  /** The page's bar for it: adds the page's product, only leads to the basket, or none, where the page has its own last step. */
  bar: "add" | "link" | null;
  product?: Product;
}

/** The shared basket on every page of the store. Nothing at all, not even its code, for a shopper who is in none. */
export function GroupLayer(props: GroupLayerProps) {
  const known = useGroupStore((s) => s.record !== null || s.over !== null);
  return known || props.served ? <GroupWatchRender {...props} /> : null;
}
