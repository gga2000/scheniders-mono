// =====================================================================
// Rihla — each perfume's room
// =====================================================================
// What the look knows about one perfume, by the product's address: its room
// photo and that photo's wall and floor colours, where the bottle stands in
// it, and (for the three with a journey) the photos of its hours, with every
// note's name at its place.
//
// The words a buyer said are shown only while a review by that buyer still
// holds them (packages/sections/src/looks/t10/quotes.ts).
//
// Still a stand-in, until the shop gives its own: Wayfarer's two scores.
//
// The home page shows every room on cards and tiles, and needs only the
// photo, its colours and where the bottle stands: `RIHLA_CARD_ROOMS`.
// =====================================================================

import { scene } from "../t3/shared";

export const RIHLA_ID = "t10_rihla";

const photo = (name: string) => scene(RIHLA_ID, name);
const clip = (name: string) => `/example-products/looks/${RIHLA_ID}/${name}.mp4`;
const both = (ar: string, en: string) => ({ ar, en });
const tag = (ar: string, en: string, x: number, y: number) => ({ label_i18n: both(ar, en), x, y });

export const RIHLA_ROOMS = {
    "rihla-wayfarer": {
        photo: photo("wayfarer-a"),
        wall: ["#7147cc", "#7d52d7", "#865ddb"],
        floor: ["#8155db", "#895cde", "#8f62e0"],
        cap: 0.27,
        ends: 0.8,
        title_i18n: both("ويفر\nانتنس", "Wayfarer\nIntense"),
        title_size: 58,
        eyebrow: "Intense Wayfarer Homme · 100 ml",
        size_i18n: both("100 مل", "100 ml"),
        sticker: [0.851, 0.3375],
        line_i18n: both("حلو ودافي · للسهرات والشتا", "Sweet and warm · for evenings and winter"),
        hold: [50, 58],
        close_photo: photo("wayfarer-t3"),
        acts: [
            {
                photo: photo("wayfarer-t1"),
                line_i18n: both("نكهة فاكهية ومنعشة تخطف الانتباه فوراً", "Fruity and fresh, it turns heads at once"),
                tags: [tag("مندرين", "Mandarin", 22, 59.6), tag("تفاح أخضر", "Green apple", 75, 57.6), tag("هيل", "Cardamom", 53, 85.6)],
            },
            {
                photo: photo("wayfarer-t2"),
                line_i18n: both("رزانة وفخامة وهدوء، مال رجل واثق من نفسه", "Calm and rich, a man sure of himself"),
                tags: [tag("عرعر", "Juniper", 24, 59.6), tag("لافندر", "Lavender", 37, 84.2)],
            },
            {
                photo: photo("wayfarer-t3"),
                line_i18n: both("يتشبع بملابسك، والناس تنتبه عليه حتى بعد ما تطلع", "It soaks into your clothes, and people notice it after you leave"),
                tags: [tag("كراميل", "Caramel", 23, 58.6), tag("باتشولي", "Patchouli", 77, 59.8), tag("فانيلا", "Vanilla", 50, 85.6)],
            },
        ],
        summary_i18n: both("حلو ودافي", "Sweet and warm"),
        summary_line_i18n: both("للسهرات وأجواء الشتا", "For evenings and winter days"),
        inspired_by: "Azzaro The Most Wanted",
        next_i18n: both("شكد يثبت؟", "How long does it last?"),
        trail: {
            photo: photo("wayfarer-trail"),
            wall: ["#6d44c4", "#7b52d1", "#8860d9"],
            floor: ["#7853bf", "#865ed9", "#8d66dc"],
            meters: [
                { label_i18n: both("الثبات", "Lasting"), score: 5 },
                { label_i18n: both("الفوحان", "Trail"), score: 4 },
            ],
            quote: {
                text: "الفوحان انطيه 8 ونص من عشرة بس الثبات يا اخي ابدااااااع … وبخيت منه الصبح لسه الريحة تفوح.",
                author: "eng. سيف",
            },
            short_quote: { text: "العطر صدمني بثباته", author: "مصطفى علي" },
        },
        alone_photo: photo("wayfarer-alone"),
        box_photo: photo("wayfarer-box"),
        box_pins: [
            { label_i18n: both("بعلبته الأصلية", "In its own box"), x: 32, top: 14, stem: 34 },
            { label_i18n: both("100 مل", "100 ml"), x: 74, top: 38, stem: 36 },
        ],
        praise: [
            { text: "مرتي شمته بية تعال اريد منه اخوي شمه تعال جيبلي واحد", author: "ياسين" },
            { text: "الريحة فخمة مال واحد مدير هههه.", author: "احمد الشمري" },
        ],
        box_quotes: [
            { text: "وصلتني العلبة مرتبة والتيستر فكرة تخبل.", author: "احمد الشمري" },
            { text: "تغليفهم يبيض الوجه اذا تريده تهديه.", author: "حازم السيد" },
        ],
        price_quote: { text: "كله اشتري عطور بمية ومية وخمسين بس ممحصل منهم بكد ثبات هذا الويفر", author: "eng. سيف" },
        day: [
            {
                photo: photo("wayfarer-day1"),
                clip: clip("wayfarer-day1"),
                heading_i18n: both("رشّة وتطلع", "One spray and out"),
                notes_i18n: both("مندرين، تفاح أخضر وهيل", "Mandarin, green apple and cardamom"),
                from: 450,
                to: 456,
            },
            {
                photo: photo("wayfarer-day2"),
                clip: clip("wayfarer-day2"),
                heading_i18n: both("يهدى ويظل وياك", "It settles and stays with you"),
                notes_i18n: both("لافندر وعرعر", "Lavender and juniper"),
                from: 790,
                to: 796,
            },
            {
                photo: photo("wayfarer-day3"),
                clip: clip("wayfarer-day3"),
                heading_i18n: both("بالليل؟ بعده عليك", "At night? Still on you"),
                notes_i18n: both("كراميل، فانيلا وباتشولي", "Caramel, vanilla and patchouli"),
                from: 1300,
                to: 1308,
            },
        ],
    },
    "rihla-charuto": {
        photo: photo("charuto-a"),
        wall: ["#0c9699", "#24a5a6", "#38aeaf"],
        floor: ["#21a5a8", "#36adad", "#42b0b1"],
        cap: 0.3,
        ends: 0.81,
        title_i18n: both("چيروتو\nتوباكو", "Charuto\nTobacco"),
        title_size: 62,
        eyebrow: "Charuto Tobacco Vanille · 100 ml",
        size_i18n: both("100 مل", "100 ml"),
        sticker: [0.836, 0.3663],
        line_i18n: both("تبغ وفانيلا · حلو ودافي", "Tobacco and vanilla · sweet and warm"),
        hold: [50, 56],
        close_photo: photo("charuto-t2"),
        acts: [
            {
                photo: photo("charuto-t1"),
                line_i18n: both("ورق تبغ وبهارات دافية", "Tobacco leaf and warm spices"),
                tags: [tag("ورق التبغ", "Tobacco leaf", 23, 60.2), tag("بهارات", "Spices", 77, 60.2)],
            },
            {
                photo: photo("charuto-t2"),
                line_i18n: both("فانيلا وتونكا وكاكاو، وزهرة التبغ", "Vanilla, tonka and cocoa, with tobacco blossom"),
                tags: [tag("فانيلا", "Vanilla", 23, 60.2), tag("زهرة التبغ", "Tobacco blossom", 77, 58), tag("تونكا", "Tonka", 25, 84.2), tag("كاكاو", "Cocoa", 67, 86.4)],
            },
            {
                photo: photo("charuto-t3"),
                line_i18n: both("فواكه مجففة وأخشاب", "Dried fruit and woods"),
                tags: [tag("فواكه مجففة", "Dried fruit", 24, 57.4), tag("أخشاب", "Woods", 77, 58.2)],
            },
        ],
        summary_i18n: both("تبغ وفانيلا", "Tobacco and vanilla"),
        summary_line_i18n: both("حلو ودافي، بلمسة بهارات", "Sweet and warm, with a touch of spice"),
        next_i18n: both("كمّل", "Go on"),
    },
    "rihla-december": {
        photo: photo("december-a"),
        wall: ["#ac202a", "#c6373b", "#d24b4b"],
        floor: ["#c02b33", "#cf383a", "#d54142"],
        cap: 0.25,
        ends: 0.83,
        title_i18n: both("ديسمبر\nأمبر", "December\nÁmbar"),
        title_size: 58,
        eyebrow: "December Ámbar · 85 ml",
        size_i18n: both("85 مل", "85 ml"),
        sticker: [0.79, 0.323],
        line_i18n: both("عنبر وكراميل وفانيلا", "Amber, caramel and vanilla"),
        hold: [50, 60],
        close_photo: photo("december-t1"),
        acts: [
            {
                photo: photo("december-t1"),
                line_i18n: both("يانسون وتفاح وجوز الهند", "Anise, apple and coconut"),
                tags: [tag("جوز الهند", "Coconut", 25, 61.2), tag("تفاح", "Apple", 76, 60), tag("يانسون", "Anise", 63, 84.2)],
            },
            {
                photo: photo("december-t2"),
                line_i18n: both("زعفران وورد وبرقوق", "Saffron, rose and plum"),
                tags: [tag("ورد", "Rose", 25, 61.2), tag("برقوق", "Plum", 77, 59.4), tag("زعفران", "Saffron", 58, 84.2)],
            },
            {
                photo: photo("december-t3"),
                line_i18n: both("كراميل وفانيلا وعنبر، على خشب الأرز", "Caramel, vanilla and amber, over cedar wood"),
                tags: [tag("عنبر وبنزوين", "Amber and benzoin", 24, 63.2), tag("أرز وطحلب", "Cedar and moss", 77, 63.8), tag("كراميل وفانيلا", "Caramel and vanilla", 50, 84.2)],
            },
        ],
        summary_i18n: both("عنبر وكراميل", "Amber and caramel"),
        summary_line_i18n: both("وفانيلا، على خشب الأرز", "And vanilla, over cedar wood"),
        next_i18n: both("كمّل", "Go on"),
    },
    "rihla-envoy": {
        photo: photo("envoy-a"),
        wall: ["#e26b21", "#f48332", "#f89043"],
        floor: ["#ee7c26", "#f78a2f", "#f99137"],
        light: true,
        cap: 0.27,
        ends: 0.82,
        title_i18n: both("انفوي\nبلو", "Envoyé\nBlue"),
        title_size: 62,
        eyebrow: "Envoyé Blue · 100 ml",
        size_i18n: both("100 مل", "100 ml"),
        sticker: [0.851, 0.3375],
        line_i18n: both("منعش · ويستقر بدفا الفانيلا", "Fresh · settles into warm vanilla"),
        hold: [50, 56],
    },
    "rihla-fusion": {
        photo: photo("fusion-a"),
        wall: ["#0840b4", "#1c4ec8", "#2658d1"],
        floor: ["#194fcc", "#2658d4", "#2e5fd8"],
        cap: 0.277,
        ends: 0.82,
        title_i18n: both("فيوجن", "Fusion"),
        title_size: 62,
        eyebrow: "Khair Fusion",
        sticker: [0.851, 0.3404],
        hold: [50, 56],
    },
    "rihla-perseviron": {
        photo: photo("perseviron-a"),
        wall: ["#0d8c62", "#2a9d72", "#49aa84"],
        floor: ["#1e9b6f", "#3ea478", "#3fa981"],
        cap: 0.247,
        ends: 0.8,
        title_i18n: both("برسيفيرون", "Perseviron"),
        title_size: 54,
        eyebrow: "Perseviron",
        sticker: [0.851, 0.3317],
        hold: [50, 54],
    },
};

type Words = { ar: string; en: string };
interface CardRoom {
    photo: string;
    wall: string[];
    floor: string[];
    light?: boolean;
    cap: number;
    ends: number;
    line_i18n?: Words;
    close_photo?: string;
}

const forCards = ({ photo: room, wall, floor, light, cap, ends, line_i18n, close_photo }: CardRoom): CardRoom => ({
    photo: room,
    wall,
    floor,
    ...(light ? { light } : {}),
    cap,
    ends,
    ...(line_i18n ? { line_i18n } : {}),
    ...(close_photo ? { close_photo } : {}),
});

export const RIHLA_CARD_ROOMS: Record<string, CardRoom> = Object.fromEntries(Object.entries(RIHLA_ROOMS).map(([slug, room]) => [slug, forCards(room)]));
