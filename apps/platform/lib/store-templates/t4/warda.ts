// Store template — Warda («وردة»), gifts and flowers.
// One bouquet at a time over its own colour, chosen by occasion on a satin
// ribbon; gifts carry their price on a hanging tag and the sender writes
// the card before sending.

import { buildT4 } from "./build";
import { giftsPack } from "../content-packs/gifts";

export const wardaTemplate = buildT4({
    id: "t4_warda",
    name_i18n: { en: "Warda", ar: "وردة" },
    description_i18n: {
        en: "For flowers and gifts: the shopper picks the occasion and the bouquet and the colour change with it, then writes the card and sends it.",
        ar: "للورد والهدايا: الزبون يختار المناسبة ويتبدل الورد واللون وياها، ويكتب الكارت ويدزها هدية.",
        ku: "بۆ گوڵ و دیاری: کڕیار بۆنەکە هەڵدەبژێرێت و گوڵ و ڕەنگەکە لەگەڵی دەگۆڕێن، پاشان کارتەکە دەنووسێت و دەینێرێت.",
    },
    brand_kit: {
        colors: {
            primary: "#8e1230",
            secondary: "#1f4a3a",
            accent: "#cdbbea",
            surface: "#f5de84",
            surface_alt: "#fdf4cf",
            ink: "#4a0d1c",
            success: "#1f4a3a",
            danger: "#8e1230",
        },
        typography: { display: "Playfair Display", body: "DM Sans", display_ar: "Noto Naskh Arabic", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "subtle" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: giftsPack,
    tagline: { ar: "ورد وهدايا توصل بكلامك.", en: "Flowers and gifts, with your words.", ku: "گوڵ و دیاری، بە قسەی خۆت." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "محل ورد وهدايا. تختار المناسبة، تكتب الكارت بكلامك، وإحنا نوصلها للي تحبه.",
            en: "A flower and gift shop. You choose the occasion and write the card in your words; we take it to the one you love.",
            ku: "دوکانی گوڵ و دیاری. بۆنەکە هەڵبژێرە، کارتەکە بە قسەی خۆت بنووسە، ئێمە دەیگەیەنینە خۆشەویستەکەت.",
        },
    },
    aboutPhoto: "/example-products/looks/t4_warda/bouquet-butter.webp",
    shopLabel: { ar: "شوف كل الهدايا", en: "See all gifts", ku: "هەموو دیارییەکان ببینە" },
    productPhoto: "portrait",
    story_style: "tags",
    browseExtras: (s) => [s("cart_bar")],
    productExtras: (s) => [s("gift_flow", { pay_by_transfer: false })],
    home: (s, grid) => [
        s("bouquet_stage"),
        grid({ heading_i18n: { ar: "من المحل اليوم", en: "In the shop", ku: "لە دوکانەکەدا" }, query: { sort: "newest", limit: 8, sold_out_last: true } }),
        s("card_writer"),
        // The card above opens it, so its own invitation is not drawn.
        s("gift_flow", { pay_by_transfer: false, teaser_heading_i18n: undefined, teaser_body_i18n: undefined }),
        s("ribbon_steps"),
        s("cart_bar"),
    ],
});
