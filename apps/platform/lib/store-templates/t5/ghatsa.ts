// Store template: Plunge («غطسة»), watches.
// A pool in the sun, drawn live. The shopper drops a diver's watch in: it
// splashes, sinks to the tiles and goes on ticking. Then the question every
// buyer asks about water: a watch pulled down from the surface to 200 metres
// finds the ones that bear each depth.

import { buildT4 } from "../t4/build";
import { watches } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_ghatsa/${name}.webp`;

export const ghatsaTemplate = buildT4({
    id: "t5_ghatsa",
    name_i18n: { en: "Plunge", ar: "غطسة" },
    description_i18n: {
        en: "For watches: a pool of live water the shopper drops a watch into, a line that sinks to 200 metres and finds what each watch bears, and the shop's name on the floor of the pool.",
        ar: "للساعات: مسبح بمي حقيقي الزبون يذب بيه الساعة، وخيط ينزل لحد 200 متر ويعرف كل ساعة شكد تتحمل، واسم المتجر على گاع المسبح.",
        ku: "بۆ کاتژمێر: مەلەوانگەیەکی ئاوی ڕاستەقینە کە کڕیار کاتژمێری تێ دەخات، هێڵێک تا ٢٠٠ مەتر دادەبەزێت و دەزانێت هەر کاتژمێرێک چەند بەرگە دەگرێت، و ناوی فرۆشگا لەسەر زەوی مەلەوانگەکە.",
    },
    brand_kit: {
        colors: {
            primary: "#ff8a3d",
            secondary: "#075c67",
            accent: "#8fe3e0",
            surface: "#07707c",
            surface_alt: "#0a6470",
            ink: "#ffffff",
            success: "#b9f2c4",
            danger: "#ffd0bd",
        },
        typography: { display: "Baloo Bhaijaan 2", body: "Baloo Bhaijaan 2", display_ar: "Baloo Bhaijaan 2", body_ar: "Baloo Bhaijaan 2", scale: "comfortable" },
        shape: { radius: "pill", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: watches,
    nearest: "fashion",
    tagline: { ar: "ساعات ما تخاف من المي.", en: "Watches that like the water.", ku: "کاتژمێر کە لە ئاو ناترسن." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "ساعات للي يغسل إيده وما ينزعها، وللي يسبح، وللي يغوص. نكتب على كل وحدة شكد تتحمل من المي حتى تختار صح. وتدفع كاش لما توصلك.",
            en: "Watches for those who wash their hands without taking it off, for those who swim and for those who dive. We write on each one how much water it bears, so you choose right. You pay in cash when it arrives.",
            ku: "کاتژمێر بۆ ئەوانەی دەستیان دەشۆن و دایناکەنن، بۆ ئەوانەی مەلە دەکەن و بۆ ئەوانەی نوقم دەبن. لەسەر هەر یەکێک دەنووسین چەند بەرگەی ئاو دەگرێت، تا بە ڕاستی هەڵبژێریت. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
    aboutPhoto: photo("ask-wide"),
    productAfter: (s) => [s("big_facts")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("drop_watch"),
        grid({
            heading_i18n: { ar: "نزل للمي", en: "Fresh in the pool", ku: "تازە لە ئاودا" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "كل الساعات", en: "All watches", ku: "هەموو کاتژمێرەکان" },
            see_all_href: "/products",
        }),
        s("water_depth"),
        s("photo_ask", {
            image_url: photo("ask"),
            image_wide_url: photo("ask-wide"),
            dark: true,
            heading_i18n: { ar: "خايف عليها من الدوش؟", en: "Afraid to shower with it?", ku: "لە دووش بۆی دەترسیت؟" },
            body_i18n: undefined,
            button_label_i18n: { ar: "اسألنا بالواتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بپرسە" },
            whatsapp_message_i18n: {
                ar: "مرحبا، أريد ساعة أسبح بيها. شنو تنصحوني؟",
                en: "Hi, I want a watch I can swim with. What do you suggest?",
                ku: "سڵاو، کاتژمێرێکم دەوێت مەلەی پێوە بکەم. چی پێشنیار دەکەن؟",
            },
        }),
        s("cart_bar"),
    ],
});
