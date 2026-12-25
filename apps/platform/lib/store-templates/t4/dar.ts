// Store template — Dar («دار»), home and furniture.
// The shop is a house: scrolling opens a door from one room into the next,
// the pieces hang on one continuous wall with no gaps and no corners, a
// drawn wall answers «will it fit?» in centimetres, and the order's steps
// are walked on a floor plan.

import { buildT4 } from "./build";
import { furniturePack } from "../content-packs/furniture";

export const darTemplate = buildT4({
    id: "t4_dar",
    name_i18n: { en: "Dar", ar: "دار" },
    description_i18n: {
        en: "For furniture and home: the shopper walks from room to room, pieces hang on one long wall, and the order's way home is drawn on a floor plan.",
        ar: "للأثاث والبيت: الزبون يتمشى من غرفة لغرفة، القطع على حايط واحد طويل، وطريق الطلب مرسوم على خريطة بيت.",
        ku: "بۆ کەلوپەلی ماڵ: کڕیار لە ژوورێکەوە بۆ ژوورێکی تر دەڕوات، پارچەکان لەسەر یەک دیواری درێژن، و ڕێگای داواکاری لەسەر نەخشەی ماڵ کێشراوە.",
    },
    brand_kit: {
        colors: {
            primary: "#9e3f1f",
            secondary: "#2b171f",
            accent: "#e9c95f",
            surface: "#dcd8d0",
            surface_alt: "#c9c3b8",
            ink: "#26211c",
            success: "#2c664b",
            danger: "#9b2c1c",
        },
        typography: { display: "Beiruti", body: "DM Sans", display_ar: "Beiruti", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "slow" },
        voice: { formality: "casual" },
    },
    pack: furniturePack,
    tagline: {
        ar: "بيتك على ذوقك، والدفع لما توصلك القطعة.",
        en: "Your home, your taste. Pay when the piece arrives.",
        ku: "ماڵەکەت بە زەوقی خۆت، پارەدان کاتێک پارچەکە دەگات.",
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "نختار قطع للبيت ونصورها مثل ما هي. اسأل عن القياس واللون وأي تفصيل قبل ما تطلب، وتدفع كاش لما توصلك.",
            en: "We choose pieces for the home and photograph them as they are. Ask about the size, the colour or any detail before you order, and pay in cash when it arrives.",
            ku: "پارچە بۆ ماڵ هەڵدەبژێرین و وەک خۆیان وێنەیان دەگرین. پێش داواکردن دەربارەی قەبارە و ڕەنگ بپرسە، و کاتێک دەگات بە کاش پارە بدە.",
        },
    },
    aboutPhoto: "/example-products/looks/t4_dar/room-living.webp",
    shopLabel: { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" },
    productPhoto: "portrait",
    story_style: "wall",
    relatedCount: 3,
    productAfter: (s) => [s("room_fit", { paint: "dark" })],
    home: (s, grid) => [
        s("room_walk"),
        grid({
            heading_i18n: { ar: "كل قطعة إلها مكان", en: "A place for every piece", ku: "هەر پارچەیەک جێی خۆی هەیە" },
            see_all_href: "/products",
            see_all_label_i18n: { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" },
        }),
        s("room_fit"),
        s("floor_plan_steps"),
    ],
});
