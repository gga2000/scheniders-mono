"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { ShopFooter, ShopHeader } from "../shop.client";
import { RailShopStyle } from "./skin";

export const RailHeader = (p: LookHeaderProps) => <ShopHeader {...p} Style={RailShopStyle} her />;
export const RailFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={RailShopStyle} her />;
