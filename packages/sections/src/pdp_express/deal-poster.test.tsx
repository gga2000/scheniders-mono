// Express deal poster (deal_spotlight): what it prints, its clock maths,
// and that the express view only swaps the plate for it on a real, dated
// deal for a product that is genuinely on sale.

import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreBaseProvider } from "../helpers/store-context";
import pdp_direct_order from "../pdp_direct_order";
import type { Props } from "../pdp_direct_order";
import { EXPRESS_IRAQ_DRAFT_PDP_PROPS, productCtx, saleProduct } from "../_pdp-fixtures";
import type { Product } from "../types";
import { DealPoster, dealEndMs, splitDealCountdown } from "./deal-poster";

function ticket(qty = 1, showSavings = true): string {
  return renderToStaticMarkup(
    <DealPoster
      title="عرض نهاية السنة"
      endMs={Date.parse("2099-12-31T20:59:59Z")}
      clockLabel="العرض يخلص بعد"
      tag="لحد ٣١ كانون الأول"
      compareLabel="كان"
      price={24000}
      compareAt={42000}
      discountPct={43}
      qty={qty}
      showSavings={showSavings}
      locale="ar"
      flash={false}
      plateRef={createRef<HTMLDivElement>()}
      onEnd={() => {}}
    />,
  );
}

describe("DealPoster", () => {
  it("prints the deal name and tag, both prices, the sticker and the saving", () => {
    const html = ticket();
    expect(html).toContain("data-deal-poster");
    expect(html).toContain("data-price-row");
    expect(html).toContain("عرض نهاية السنة");
    expect(html).toContain("لحد ٣١ كانون الأول");
    expect(html).toContain("كان");
    expect(html).toContain("42,000");
    expect(html).toContain("24,000");
    expect(html).toContain("43٪");
    expect(html).toContain("توفّر 18,000");
  });

  it("multiplies the saving by the quantity", () => {
    expect(ticket(2)).toContain("توفّر 36,000 د.ع على 2 قطع");
  });

  it("leaves the tag out when it is empty", () => {
    const html = renderToStaticMarkup(
      <DealPoster
        title="عرض نهاية السنة"
        tag=""
        endMs={Date.parse("2099-12-31T20:59:59Z")}
        clockLabel="العرض يخلص بعد"
        compareLabel="كان"
        price={24000}
        compareAt={42000}
        discountPct={43}
        qty={1}
        showSavings
        locale="ar"
        flash={false}
        plateRef={createRef<HTMLDivElement>()}
        onEnd={() => {}}
      />,
    );
    expect(html).not.toContain("deal_spotlight.tag_i18n");
  });

  it("leaves the saving out unless show_savings is on", () => {
    expect(ticket(1, false)).not.toContain("توفّر");
  });

  it("draws a timer that shows dashes until it mounts", () => {
    const html = ticket();
    expect(html).toContain('role="timer"');
    expect(html).toContain("العرض يخلص بعد");
    expect(html).toContain("--");
  });
});

describe("dealEndMs", () => {
  it("reads an ISO date", () => {
    expect(dealEndMs("2026-12-31T20:59:59Z")).toBe(Date.UTC(2026, 11, 31, 20, 59, 59));
  });

  it("is null for no date or a broken one", () => {
    expect(dealEndMs(undefined)).toBeNull();
    expect(dealEndMs("")).toBeNull();
    expect(dealEndMs("soon")).toBeNull();
  });
});

describe("splitDealCountdown", () => {
  it("splits into whole days and the rest", () => {
    const ms = ((27 * 24 + 23) * 3600 + 45 * 60 + 12) * 1000 + 999;
    expect(splitDealCountdown(ms)).toEqual({ days: 27, hours: 23, minutes: 45, seconds: 12 });
  });

  it("never goes below zero", () => {
    expect(splitDealCountdown(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

const DEAL: NonNullable<Props["deal_spotlight"]> = {
  title_i18n: { ar: "عرض نهاية السنة", en: "Year-end deal" },
  tag_i18n: { ar: "لحد ٣١ كانون الأول", en: "Until 31 Dec" },
  ends_at: "2099-12-31T20:59:59Z",
};

function page(props: Props, product: Product = saleProduct): string {
  return renderToStaticMarkup(
    <StoreBaseProvider base="/s/fixture-store">
      <pdp_direct_order.render props={props} ctx={productCtx(product)} />
    </StoreBaseProvider>,
  );
}

describe("express view with deal_spotlight", () => {
  it("swaps the price plate and the offer clock for the poster", () => {
    const html = page({ ...EXPRESS_IRAQ_DRAFT_PDP_PROPS, deal_spotlight: DEAL });
    expect(html).toContain("data-deal-poster");
    expect(html.match(/data-price-row/g)).toHaveLength(1);
    expect(html).not.toContain("offer_clock.label_i18n");
    expect(html).toContain("العرض يخلص بعد");
    expect(html).toContain("لحد ٣١ كانون الأول");
    expect(html).toContain("كان");
  });

  it("keeps today's plate when the end is not a date", () => {
    const html = page({ ...EXPRESS_IRAQ_DRAFT_PDP_PROPS, deal_spotlight: { ...DEAL, ends_at: "soon" } });
    expect(html).not.toContain("data-deal-poster");
    expect(html).toContain("data-price-row");
  });

  it("keeps today's plate for a product that is not on sale", () => {
    const full: Product = { ...saleProduct, compare_at_price: null };
    const html = page({ ...EXPRESS_IRAQ_DRAFT_PDP_PROPS, deal_spotlight: DEAL }, full);
    expect(html).not.toContain("data-deal-poster");
  });

  it("is byte-identical to today without the prop", () => {
    const base = { ...EXPRESS_IRAQ_DRAFT_PDP_PROPS };
    expect(page({ ...base, deal_spotlight: undefined })).toBe(page(base));
  });
});
