import { describe, expect, it } from "vitest";
import definition from "./post_purchase_offer";
import { OFFER_CARD_COPY, RETIRED_OFFER_CARD_COPY, withCurrentOfferCardCopy } from "./post_purchase_offer.copy";

describe("post_purchase_offer shipped copy", () => {
  it("reads a store still holding the old seeded words as today's words", () => {
    const seeded = { ...definition.defaultProps, ...RETIRED_OFFER_CARD_COPY };
    const shown = withCurrentOfferCardCopy(seeded);
    expect(shown.accept_label_i18n).toEqual(OFFER_CARD_COPY.accept_label_i18n);
    expect(shown.accepted_i18n).toEqual(OFFER_CARD_COPY.accepted_i18n);
  });

  it("keeps the merchant's own words", () => {
    const own = { ...definition.defaultProps, accept_label_i18n: { ar: "ضيفها هسه", en: "Add it now" } };
    expect(withCurrentOfferCardCopy(own).accept_label_i18n).toEqual({ ar: "ضيفها هسه", en: "Add it now" });
  });

  it("is the section's withCurrentCopy, and new stores get today's words", () => {
    expect(definition.withCurrentCopy).toBe(withCurrentOfferCardCopy);
    expect(definition.defaultProps.accept_label_i18n).toEqual(OFFER_CARD_COPY.accept_label_i18n);
  });
});
