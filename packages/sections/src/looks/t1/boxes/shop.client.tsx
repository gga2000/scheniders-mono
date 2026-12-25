"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { ShopFooter, ShopHeader } from "../shop.client";
import { BoxesShopStyle } from "./skin";

export const BoxesHeader = (p: LookHeaderProps) => <ShopHeader {...p} Style={BoxesShopStyle} />;
export const BoxesFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={BoxesShopStyle} />;
