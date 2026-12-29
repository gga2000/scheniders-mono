// The details each trade here describes its goods with: the cars a part fits,
// the litres a fridge holds. A shop that starts on a look gets them with it;
// one that changed to it later is offered them (../look-details.ts).

import { CAR_FIT_KEY, WORKS_ON_KEY, type I18nString } from "@scheniders/shared";
import type { PackAttribute } from "../content-packs/types";

export const t = (ar: string, en: string, ku: string): I18nString => ({ ar, en, ku });

/** A number with its unit, comparable between two products. */
export const num = (key: string, name_i18n: I18nString, unit_i18n: I18nString, max: number, order: number): PackAttribute => ({
    key,
    name_i18n,
    kind: "range",
    range_min: 0,
    range_max: max,
    unit_i18n,
    is_filterable: true,
    is_comparable: true,
    display_order: order,
});

export const text = (key: string, name_i18n: I18nString, order: number): PackAttribute => ({
    key,
    name_i18n,
    kind: "text",
    is_comparable: true,
    display_order: order,
});

const POWER = t("القوة", "Power", "هێز");
export const WEIGHT = t("الوزن", "Weight", "کێش");
export const MATERIAL = t("المادة", "Material", "کەرەستە");
const PIECES = t("القطع", "Pieces", "پارچەکان");

const GIGA = t("كيكا", "GB", "گیگا");
const WATT = t("واط", "W", "وات");
const VOLT = t("فولت", "V", "ڤۆڵت");

export const NIGHTDESK_DETAILS: PackAttribute[] = [
    text("cpu", t("المعالج", "Processor", "پرۆسێسەر"), 1),
    num("ram_gb", t("الرام", "Memory", "ڕام"), GIGA, 256, 2),
    num("storage_gb", t("الخزن", "Storage", "بیرگە"), GIGA, 8000, 3),
    num("screen_in", t("حجم الشاشة", "Screen size", "قەبارەی شاشە"), t("إنج", "in", "ئینج"), 65, 4),
    num("refresh_hz", t("سرعة الشاشة", "Refresh rate", "خێرایی شاشە"), t("هرتز", "Hz", "هێرتز"), 540, 5),
    num("weight_g", WEIGHT, t("غرام", "g", "گرام"), 40000, 6),
    text("connection", t("الربط", "Connection", "بەستنەوە"), 7),
];

export const ENAMEL_DETAILS: PackAttribute[] = [
    num("capacity_l", t("السعة", "Capacity", "گنجایش"), t("لتر", "L", "لیتر"), 1000, 1),
    num("load_kg", t("تشيل", "Load", "هەڵدەگرێت"), t("كيلو", "kg", "کیلۆ"), 30, 2),
    num("power_w", POWER, WATT, 5000, 3),
    num("noise_db", t("الصوت", "Noise", "دەنگ"), t("ديسيبل", "dB", "دێسیبڵ"), 100, 4),
    text("warranty", t("الكفالة", "Warranty", "گەرەنتی"), 5),
];

export const LIVERY_DETAILS: PackAttribute[] = [
    text(CAR_FIT_KEY, t("يركب على", "Fits", "دەگونجێت لەگەڵ"), 1),
    num("voltage_v", t("الكهرباء", "Voltage", "کارەبا"), VOLT, 240, 2),
    num("power_w", POWER, WATT, 2000, 3),
    text("material", MATERIAL, 4),
    text("pieces", PIECES, 5),
];

export const WORKSHOP_DETAILS: PackAttribute[] = [
    text(WORKS_ON_KEY, t("يشتغل على", "Works on", "کار دەکات لەسەر"), 1),
    num("power_w", POWER, WATT, 5000, 2),
    num("voltage_v", t("الفولتية", "Voltage", "ڤۆڵتاژ"), VOLT, 400, 3),
    text("size", t("القياس", "Size", "پێوانە"), 4),
    text("material", MATERIAL, 5),
    text("pieces", PIECES, 6),
];
