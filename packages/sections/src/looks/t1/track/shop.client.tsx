"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { ShopFooter, ShopHeader } from "../shop.client";
import { TrackShopStyle } from "./skin";

export const TrackHeader = (p: LookHeaderProps) => <ShopHeader {...p} Style={TrackShopStyle} />;
/** The ball is the full stop after the shop's name. */
export const TrackFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={TrackShopStyle} stop={<i aria-hidden="true" className="t1k-rolls" />} />;
