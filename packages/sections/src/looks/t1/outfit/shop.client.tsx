"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { ShopFooter, ShopHeader } from "../shop.client";
import { OutfitShopStyle } from "./skin";

export const OutfitHeader = (p: LookHeaderProps) => <ShopHeader {...p} Style={OutfitShopStyle} />;
export const OutfitFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={OutfitShopStyle} />;
