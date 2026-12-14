"use client";

import type { MouseEvent } from "react";
import { useShopWindow } from "@/store/use-shop-window";

/**
 * For a link to a shop page on Merchants: a plain click opens the shop window
 * over the list instead. The link keeps its address, so a middle click, or a
 * click with Ctrl, Cmd or Shift held, still opens the shop page in a new tab.
 */
export function useShopLink(): (shopId: string) => (event: MouseEvent<HTMLAnchorElement>) => void {
  const open = useShopWindow((s) => s.open);
  return (shopId) => (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(shopId);
  };
}
