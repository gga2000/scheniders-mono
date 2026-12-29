"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { ShopFooter, ShopHeader } from "../shop.client";
import { TrackShopStyle } from "./skin";

export const TrackHeader = (p: LookHeaderProps) => <ShopHeader {...p} Style={TrackShopStyle} />;
export const TrackFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={TrackShopStyle} />;
