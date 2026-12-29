import type { LookLabels } from "../types";

export const OUTFIT_LABELS: LookLabels = {
    fields: {
        scene: { en: "The room the product stands in", ar: "المكان اللي توقف بيه القطعة", ku: "ئەو شوێنەی پارچەکەی تێدا دەوەستێت" },
        add_label: { en: "Add button text", ar: "نص زر الإضافة", ku: "دەقی دوگمەی زیادکردن" },
        strips: { en: "Rows, top to bottom", ar: "الصفوف من فوق ليجوّه", ku: "ڕیزەکان لە سەرەوە بۆ خوارەوە" },
        show_shuffle: { en: "Show the shuffle button", ar: "إظهار زر الطقم العشوائي", ku: "دوگمەی جلی هەڕەمەکی پیشان بدە" },
        show_count: { en: "Show the number of pieces", ar: "إظهار عدد القطع", ku: "ژمارەی پارچەکان پیشان بدە" },
        focus_x: { en: "Where the main thing is in the photo (0 left, 100 right)", ar: "مكان الشي المهم بالصورة (0 يسار، 100 يمين)", ku: "شوێنی شتە گرنگەکە لە وێنەکەدا (0 چەپ، 100 ڕاست)" },
        worn_product_ids: { en: "Products worn in the photo", ar: "القطع الملبوسة بالصورة", ku: "پارچە لەبەرکراوەکانی وێنەکە" },
    },
    options: {
        outfit: { en: "Studio, the name behind the piece", ar: "استوديو، واسم القطعة وراها", ku: "ستۆدیۆ، ناوی پارچەکە لە پشتییەوە" },
    },
    sections: {
        outfit_builder: {
            strips: {
                help: {
                    en: "Each row is a category the shopper swipes through. A row without one takes a share of your products.",
                    ar: "كل صف تصنيف يقلّب بيه الزبون. والصف اللي ما بيه تصنيف ياخذ حصة من منتجاتك.",
                    ku: "هەر ڕیزێک پۆلێکە کڕیار تێیدا دەگەڕێت. ڕیزی بێ پۆل بەشێک لە بەرهەمەکانت وەردەگرێت.",
                },
            },
        },
        outfit_scene: {
            worn_product_ids: {
                help: {
                    en: "Only what can be seen in the photo: the names and prices stand beside it.",
                    ar: "بس القطع اللي باينة بالصورة: أساميها وأسعارها تطلع يمها.",
                    ku: "تەنها ئەوانەی لە وێنەکەدا دیارن: ناو و نرخیان لە تەنیشتی دەردەکەون.",
                },
            },
        },
    },
};
