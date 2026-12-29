"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { ShopFooter, ShopHeader } from "../shop.client";
import { LapisShopStyle } from "./skin";

export const LapisHeader = (p: LookHeaderProps) => <ShopHeader {...p} Style={LapisShopStyle} />;
export const LapisFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={LapisShopStyle} />;
