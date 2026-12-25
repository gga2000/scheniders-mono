// The details each trade here describes its goods with: the cars a part fits,
// the litres a fridge holds. A shop that starts on a look gets them with it.
// They live in a file of their own because the product page offers them to a
// shop that changed to the look later, and it must not load the templates.

import { CAR_FIT_KEY, type I18nString } from "@scheniders/shared";
import { electronicsPack } from "../content-packs/electronics";
import type { PackAttribute } from "../content-packs/types";

export const t = (ar: string, en: string): I18nString => ({ ar, en });

/** A number with its unit, comparable between two products. */
const num = (key: string, ar: string, en: string, unitAr: string, unitEn: string, max: number, order: number): PackAttribute => ({
    key,
    name_i18n: t(ar, en),
    kind: "range",
    range_min: 0,
    range_max: max,
    unit_i18n: t(unitAr, unitEn),
    is_filterable: true,
    is_comparable: true,
    display_order: order,
});

const text = (key: string, ar: string, en: string, order: number): PackAttribute => ({
    key,
    name_i18n: t(ar, en),
    kind: "text",
    is_comparable: true,
    display_order: order,
});

export const NIGHTDESK_DETAILS: PackAttribute[] = [
    text("cpu", "المعالج", "Processor", 1),
    num("ram_gb", "الرام", "Memory", "كيكا", "GB", 256, 2),
    num("storage_gb", "الخزن", "Storage", "كيكا", "GB", 8000, 3),
    num("screen_in", "حجم الشاشة", "Screen size", "إنج", "in", 65, 4),
    num("refresh_hz", "سرعة الشاشة", "Refresh rate", "هرتز", "Hz", 540, 5),
    num("weight_g", "الوزن", "Weight", "غرام", "g", 40000, 6),
    text("connection", "الربط", "Connection", 7),
];

export const ENAMEL_DETAILS: PackAttribute[] = [
    num("capacity_l", "السعة", "Capacity", "لتر", "L", 1000, 1),
    num("load_kg", "تشيل", "Load", "كيلو", "kg", 30, 2),
    num("power_w", "القوة", "Power", "واط", "W", 5000, 3),
    num("noise_db", "الصوت", "Noise", "ديسيبل", "dB", 100, 4),
    text("warranty", "الكفالة", "Warranty", 5),
];

export const LIVERY_DETAILS: PackAttribute[] = [
    text(CAR_FIT_KEY, "يركب على", "Fits", 1),
    num("voltage_v", "الكهرباء", "Voltage", "فولت", "V", 240, 2),
    num("power_w", "القوة", "Power", "واط", "W", 2000, 3),
    text("material", "المادة", "Material", 4),
    text("pieces", "القطع", "Pieces", 5),
];

export const WORKSHOP_DETAILS: PackAttribute[] = [
    num("power_w", "القوة", "Power", "واط", "W", 5000, 1),
    num("voltage_v", "الفولتية", "Voltage", "فولت", "V", 400, 2),
    text("size", "القياس", "Size", 3),
    text("material", "المادة", "Material", 4),
    text("pieces", "القطع", "Pieces", 5),
];

/** By look (template id). Volt lines its devices up by the electronics trade's own details. */
export const LOOK_DETAILS: Record<string, PackAttribute[]> = {
    t2_volt: electronicsPack.attributes,
    t2_nightdesk: NIGHTDESK_DETAILS,
    t2_enamel: ENAMEL_DETAILS,
    t2_livery: LIVERY_DETAILS,
    t2_workshop: WORKSHOP_DETAILS,
};
