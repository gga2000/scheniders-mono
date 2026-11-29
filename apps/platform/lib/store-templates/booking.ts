// =====================================================================
// Store template — Booking («حجوزات»)
// =====================================================================
// For salons, barbers, clinics, studios and any shop whose product is a
// time, not a parcel. The calendar is the shop window: the page opens on
// the next free time (worked out from the real calendar), the shopper
// picks one or more services and their minutes add up, picks who (when the
// shop has more than one person), then a day and a time that really fits.
// Name and phone only; nothing is paid until the visit.
//
// Pale sage paper, white cards, mist and sand tints, deep green ink and one
// teal for every action with white on it. Readex Pro headings over IBM
// Plex Sans Arabic, 26 to 36px corners, glass on the chip and the bar.
//
// Honesty: services, minutes, prices, staff and hours are the merchant's
// own; nothing shows a time until the shop sets its hours; booked times are
// struck through, never hidden to fake scarcity. No reminder is promised
// (none is sent yet), no deposit, no reviews.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, storyPages } from "./common";
import { bookingPack } from "./content-packs/booking";
import type { ContentPack } from "./content-packs/types";

export const BOOKING_ID = "booking";

const s = makeSectionFactory(BOOKING_ID);

/**
 * The pack a new Booking store is given: its niche's categories and starter
 * services, with Booking's own promises, story, policies, questions and
 * footer line, so no pack promises a parcel, a delivery or a return for a
 * shop that sells a time.
 */
export function adaptBookingPack(niche: ContentPack): ContentPack {
    return {
        ...niche,
        story: bookingPack.story,
        trust: bookingPack.trust,
        trust_bottom: bookingPack.trust,
        pdp_policies: bookingPack.pdp_policies,
        faq: bookingPack.faq,
        faq_orders: bookingPack.faq_orders,
        tagline_i18n: bookingPack.tagline_i18n,
    };
}

const pack = adaptBookingPack(bookingPack);
const BOOK_NOW = { ar: "احجز هسه", en: "Book now", ku: "ئێستا بگرە" };

function buildBooking(): StoreTemplate {
    return {
        id: BOOKING_ID,
        version: 1,
        name_i18n: { en: "Booking", ar: "حجوزات" },
        adaptPack: adaptBookingPack,
        description_i18n: {
            en: "For salons, barbers and clinics: the page opens on your next free time, the shopper picks services (their minutes add up), who, and a day and time that really fits, and pays at your shop.",
            ar: "للصالونات والحلاقين والعيادات: الصفحة تفتح على أقرب وكت فاضي، الزبون يختار الخدمات (دقايقها تنجمع)، ويّا منو، ويوم ووكت يكفي فعلاً، ويدفع بمحلك.",
        },
        brand_kit: {
            colors: {
                primary: "#0f766e",
                secondary: "#142624",
                accent: "#f3ece2",
                surface: "#f6f8f5",
                surface_alt: "#ffffff",
                ink: "#142624",
                success: "#1f7a4d",
                danger: "#a23a22",
            },
            typography: {
                display: "Readex Pro",
                body: "IBM Plex Sans Arabic",
                display_ar: "Readex Pro",
                body_ar: "IBM Plex Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "pill", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: false,
                show_cart: false,
                sticky: true,
            }),
            footer: s("site_footer", {
                layout: "info_panel",
                ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}),
            }),
        },
        pages: {
            home: [
                s("booking_hero", {
                    title_i18n: { ar: "موعدك جاهز بدقيقة.", en: "Your booking, ready in a minute.", ku: "کاتەکەت لە خولەکێکدا ئامادەیە." },
                    highlight_i18n: { ar: "بدقيقة.", en: "minute.", ku: "خولەکێکدا" },
                }),
                // Each draws nothing until the store has services and hours.
                s("service_picker"),
                // Only with two or more staff.
                s("staff_picker"),
                s("booking_slots"),
                s("booking_info"),
                s("booking_bar"),
            ],
            // A category is booked where it is listed: its services, then
            // who, a time and the bar. No cart cards for a time.
            category: [s("service_picker"), s("staff_picker"), s("booking_slots"), s("booking_bar")],
            product: [
                // One column on a wide screen, like the booking button under it.
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: true,
                    look: "plain",
                }),
                s("pdp_info_block", { layout: "calm", show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                // Minutes, price and «احجز هالخدمة» to the booking on home.
                s("booking_service"),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies.map((p) => ({ ...p })),
                }),
            ],
            // The story in one calm column with a way to the booking, every
            // question as one quiet list, and a contact page for the footer.
            ...storyPages(s, pack, { link: { label_i18n: BOOK_NOW, href: "/#book" } }),
            ...commercePages(s, { productCardStyle: "catalog", trust: pack.trust.slice(0, 3) }),
            // The search: the catalogue's cards with «احجز» on each service
            // (nothing goes to a cart) and the search field (from `?q=`).
            search: [
                s("product_grid", {
                    mode: "auto",
                    card_style: "catalog",
                    card_action: "book",
                    query: { sort: "newest", limit: 48 },
                    heading_i18n: undefined,
                    catalog_controls: true,
                    catalog_page_size: 12,
                    catalog_search: true,
                }),
            ],
        },
    };
}

export const bookingTemplate: StoreTemplate = buildBooking();
