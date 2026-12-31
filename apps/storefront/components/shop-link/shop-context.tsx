"use client";

import { createContext, useContext } from "react";
import type { Dozens } from "@/lib/shop-link/cart";
import type { ShopCall } from "@/lib/shop-link/calls";
import type { ShopPageData } from "@/lib/shop-link/page-data";
import type { ShopWords } from "@/lib/shop-link/words";

export type ShopTab = "goods" | "account" | "lists";

export interface ShopDesk {
  page: ShopPageData;
  words: ShopWords;
  /** Opens the merchant's WhatsApp with these words; null when the store wrote no number. */
  chat: (text: string) => string | null;
  go: (tab: ShopTab) => void;
  dozens: Dozens;
  /** How many dozens of one good it wants. */
  pick: (key: string, dozens: number) => void;
  /** Puts a whole list in place of what it picked. */
  putList: (dozens: Dozens) => void;
  /** Tells the merchant's side something. True once it is written; when it is not, the page says why. */
  tell: (call: ShopCall) => Promise<boolean>;
  busy: boolean;
}

const ShopContext = createContext<ShopDesk | null>(null);
export const ShopProvider = ShopContext.Provider;

export function useShop(): ShopDesk {
  const desk = useContext(ShopContext);
  if (!desk) throw new Error("useShop outside a shop's page");
  return desk;
}
