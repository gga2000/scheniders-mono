// @vitest-environment jsdom
// The Booking pieces on the page: Arabic rows are right-to-left boxes (never
// reversed rows, whose scrolling overflow is hidden), a service's catalogue
// card says «احجز» and opens the booking with that service chosen, and the
// service list and the staff chips are the same in both languages.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent } from "@testing-library/react";
import { CatalogCard } from "./helpers/catalog-card";
import { useBooking } from "./helpers/booking-store";
import type { BookingService } from "./helpers/booking-services";
import { mountInStore } from "./_cart-checkout-test-utils";
import { ServicePickerClient } from "./service_picker.client";
import { StaffPickerClient } from "./staff_picker.client";
import type { Product } from "./types";

beforeEach(() => {
  // The calendar read after mount: never answers in a test.
  vi.stubGlobal("fetch", () => new Promise(() => undefined));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useBooking.setState({ serviceIds: [], staff: [], choice: "any", status: "idle", tenantId: null });
});

const hair: BookingService = { id: "hair", name: "قص وتصفيف", line: "قص، غسل وتجفيف", minutes: 60, price: 15000, image: null, href: "/products/hair" };
const nails: BookingService = { id: "nails", name: "مناكير", line: null, minutes: 75, price: 20000, image: null, href: "/products/nails" };

const service = (over: Partial<Product> = {}): Product => ({
  id: "hair",
  slug: "hair",
  name: "قص وتصفيف",
  price: 15000,
  stock_quantity: 0,
  reserved_quantity: 0,
  is_archived: false,
  product_type: "service",
  booking_enabled: true,
  duration_minutes: 60,
  ...over,
});

describe("the catalogue card of a service", () => {
  it("says «احجز» and opens the booking with the service chosen, adding nothing to a cart", () => {
    const view = mountInStore(<CatalogCard product={service()} locale="ar" action="book" />).container;
    const link = view.querySelector<HTMLAnchorElement>("[data-booking-book]");
    expect(link?.getAttribute("href")).toBe("/s/fixture-store?service=hair#book");
    expect(link?.textContent).toBe("احجز");
    expect(view.querySelector("[data-catalog-add]")).toBeNull();
    // English words.
    cleanup();
    const en = mountInStore(<CatalogCard product={service()} locale="en" action="book" />).container;
    expect(en.querySelector("[data-booking-book]")?.textContent).toBe("Book");
  });

  it("a product that is not a bookable service keeps its normal corner", () => {
    const view = mountInStore(<CatalogCard product={service({ product_type: "physical", stock_quantity: 5 })} locale="ar" action="book" />).container;
    expect(view.querySelector("[data-booking-book]")).toBeNull();
  });
});

describe("Arabic reading order", () => {
  it("draws the services, their tally and the staff chips as right-to-left boxes", () => {
    useBooking.setState({
      staff: [
        { id: "s1", name: "سارة", service_ids: ["hair"] },
        { id: "s2", name: "زينب", service_ids: ["hair", "nails"] },
      ] as never,
    });
    const picker = mountInStore(
      <ServicePickerClient tenantId="t" services={[hair, nails]} heading="شتحتاج؟" sub="" showImages={false} locale="ar" />,
    ).container;
    const staff = mountInStore(
      <StaffPickerClient tenantId="t" services={[hair, nails]} heading="ويّا منو؟" sub="" showServices locale="ar" />,
    ).container;
    for (const view of [picker, staff]) expect(view.innerHTML).not.toContain("flex-row-reverse");
    expect(staff.querySelector("[role=group]")?.className).toContain("[direction:rtl]");
    expect(picker.querySelector("[data-booking-tally]")?.className).toContain("[direction:rtl]");
    // English keeps plain rows.
    cleanup();
    const en = mountInStore(
      <StaffPickerClient tenantId="t" services={[hair, nails]} heading="Who?" sub="" showServices locale="en" />,
    ).container;
    expect(en.querySelector("[role=group]")?.className).not.toContain("[direction:rtl]");
  });

  it("choosing a service fills the tally and the bar", () => {
    const view = mountInStore(
      <ServicePickerClient tenantId="t" services={[hair, nails]} heading="شتحتاج؟" sub="" showImages={false} locale="ar" />,
    ).container;
    fireEvent.click(view.querySelector<HTMLButtonElement>('[data-booking-service="hair"]') as HTMLButtonElement);
    fireEvent.click(view.querySelector<HTMLButtonElement>('[data-booking-service="nails"]') as HTMLButtonElement);
    expect(useBooking.getState().serviceIds).toEqual(["hair", "nails"]);
    expect(view.querySelector("[data-booking-tally]")?.textContent).toContain("135");
  });
});
