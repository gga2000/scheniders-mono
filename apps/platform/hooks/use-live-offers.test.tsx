// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_LIVE_OFFERS } from "@scheniders/shared";
import type { BuilderOfferRow } from "@/lib/offers/builder-model";

const shop = vi.hoisted(() => ({ offers: [] as unknown[], paused: false, allowed: true as boolean | undefined }));
vi.mock("@/hooks/use-offer-builder", () => ({
    useBuilderOffers: () => ({ data: shop.offers, isError: false }),
    useProductGroups: () => ({ data: [], isError: false }),
}));
vi.mock("@/hooks/use-offers", () => ({ useOfferSettings: () => ({ data: { offers_paused: shop.paused }, isError: false }) }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeatureKnown: () => shop.allowed }));

import { useLiveOffers } from "./use-live-offers";

const offer = (id: string, change: Partial<BuilderOfferRow> = {}): BuilderOfferRow => ({
    id, name: null, scope_kind: "store", group_id: null, product_ids: [], min_subtotal_iqd: null, min_pieces: null, governorates: [],
    reward_kind: "percent", reward_value: 20, is_active: true, combines: false, starts_at: null, ends_at: null, loss_confirmed_at: null,
    access: "auto", max_orders: null, once_per_phone: false, show_left: false, created_at: "2026-12-24T00:00:00Z", ...change,
});
const live = () => renderHook(() => useLiveOffers()).result.current.live;

beforeEach(() => Object.assign(shop, { offers: [], paused: false, allowed: true }));

describe("the offers a price list is priced by", () => {
    it("are the ones every buyer gets, not one behind a code, for the first orders or once per number", () => {
        shop.offers = [offer("all"), offer("code", { access: "key" }), offer("first", { max_orders: 100 }), offer("once", { once_per_phone: true }), offer("off", { is_active: false })];
        expect(live()?.rules.map((rule) => rule.id)).toEqual(["all"]);
    });

    it("are none while the shop has them paused or its plan has no offers, and unknown until the plan is read", () => {
        shop.offers = [offer("all")];
        shop.paused = true;
        expect(live()).toBe(NO_LIVE_OFFERS);
        Object.assign(shop, { paused: false, allowed: false });
        expect(live()).toBe(NO_LIVE_OFFERS);
        shop.allowed = undefined;
        expect(live()).toBeUndefined();
    });
});
