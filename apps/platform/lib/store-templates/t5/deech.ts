// Store template: Rooster («ديچ»), watches.
// A rooster asleep before dawn with a watch round his neck. The shopper wakes
// him, he crows, and the sun comes up. Then the morning itself: slide a yolk
// from five to noon and see which watch gets up with you. The watches stand
// on eggs, on the colour of the page.

import { buildT4 } from "../t4/build";
import { watches } from "./trades";

const photo = (name: string) => `/example-products/looks/t5_deech/${name}.webp`;

export const deechTemplate = buildT4({
    id: "t5_deech",
    name_i18n: { en: "Rooster", ar: "ديچ" },
    description_i18n: {
        en: "For watches: a sleeping rooster the shopper wakes with a tap, a yolk that slides from dawn to noon and finds a watch for every hour, and watches that stand on eggs.",
        ar: "للساعات: ديچ نايم الزبون يصحّيه بدوسة ويصيح، وصفار بيضة يمشي من الفجر للظهر ويلكه ساعة لكل وقت، والساعات واگفة على بيض.",
        ku: "بۆ کاتژمێر: کەڵەشێرێکی نوستوو کە کڕیار بە دەست لێدان هەڵیدەستێنێت، زەردێنەیەک لە بەرەبەیانەوە تا نیوەڕۆ دەخلیسکێت و بۆ هەر کاتێک کاتژمێرێک دەدۆزێتەوە، و کاتژمێرەکان لەسەر هێلکە وەستاون.",
    },
    brand_kit: {
        colors: {
            primary: "#ffc22e",
            secondary: "#a9330f",
            accent: "#ffd873",
            surface: "#c8431a",
            surface_alt: "#b23812",
            ink: "#ffffff",
            success: "#d6f5b0",
            danger: "#ffe0d1",
        },
        typography: { display: "Playpen Sans Arabic", body: "Playpen Sans Arabic", display_ar: "Playpen Sans Arabic", body_ar: "Playpen Sans Arabic", scale: "comfortable" },
        shape: { radius: "pill", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    pack: watches,
    nearest: "fashion",
    tagline: { ar: "ساعات تگعدك بمزاج.", en: "Watches worth waking up for.", ku: "کاتژمێر کە شایانی هەستانن." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "نحب الساعات، وعدنا ساعة لكل واحد: للي يگعد قبل الشمس وللي يگعد ورا الغدا. اسألنا عن أي وحدة، وتدفع كاش لما توصلك.",
            en: "We love watches, and we have one for everybody: those who are up before the sun and those who are up after lunch. Ask us about any of them. You pay in cash when it arrives.",
            ku: "حەزمان لە کاتژمێرە، و بۆ هەموو کەسێک یەکێکمان هەیە: بۆ ئەوانەی پێش خۆر هەڵدەستن و ئەوانەی دوای نانی نیوەڕۆ. دەربارەی هەر یەکێک لێمان بپرسە. کاتێک دەگات بە کاش پارە دەدەیت.",
        },
    },
    shopLabel: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
    aboutPhoto: photo("ask-wide"),
    productAfter: (s) => [s("big_facts")],
    catalogLine: { ar: "", en: "", ku: "" },
    quantityPrices: true,
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("wake_rooster"),
        grid({
            heading_i18n: { ar: "طازة من القن", en: "Fresh from the coop", ku: "تازە لە کولانەوە" },
            query: { sort: "newest", limit: 10, sold_out_last: true },
            see_all_label_i18n: { ar: "كل الساعات", en: "All watches", ku: "هەموو کاتژمێرەکان" },
            see_all_href: "/products",
        }),
        s("wake_hour"),
        s("photo_ask", {
            image_url: photo("ask"),
            image_wide_url: photo("ask-wide"),
            dark: true,
            heading_i18n: { ar: "محتار؟ اسأل الديچ", en: "Not sure? Ask the rooster", ku: "دوودڵیت؟ لە کەڵەشێر بپرسە" },
            body_i18n: undefined,
            button_label_i18n: { ar: "اسألنا بالواتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بپرسە" },
            whatsapp_message_i18n: {
                ar: "مرحبا، محتار شنو أختار من الساعات. تساعدوني؟",
                en: "Hi, I cannot decide which watch to get. Can you help?",
                ku: "سڵاو، ناتوانم بڕیار لەسەر کاتژمێر بدەم. یارمەتیم دەدەن؟",
            },
        }),
        s("cart_bar"),
    ],
});
