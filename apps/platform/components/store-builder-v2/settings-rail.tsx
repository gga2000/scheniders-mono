"use client";

// =====================================================================
// SettingsRail — every settings screen, in four groups
// =====================================================================
// The rail's Settings block: a search box, four coloured group tiles, and
// the screens of the group picked. One group shows at a time, in a space
// that fits the longest one, so nothing sits below the window and the tiles
// never move under the pointer. Opening a screen from anywhere (a link, the
// guide, store health) shows its group.
//
// The search looks at each screen's name in every language and at the words
// merchants use for it, across all four groups.
// =====================================================================

import { useEffect, useMemo, useState } from "react";
import { Palette, Search, ShoppingBag, Truck, Wrench, X, type LucideIcon } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { STRINGS, t } from "@/lib/editor-i18n";
import type { SettingsSectionId } from "./page-tree";

export type SettingsGroupId = "look" | "sell" | "deliver" | "tools";

interface SettingsGroup {
    id: SettingsGroupId;
    icon: LucideIcon;
    labelKey: keyof typeof STRINGS.page_tree;
    /** `.sb-tile--*` colour the tile and its search results share. */
    tint: string;
    settings: readonly SettingsSectionId[];
}

export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
    {
        id: "look",
        icon: Palette,
        labelKey: "settings_group_look",
        tint: "sb-tile--products",
        settings: ["brand_kit", "nav", "custom_pages", "single_product", "template_updates", "i18n"],
    },
    {
        id: "sell",
        icon: ShoppingBag,
        labelKey: "settings_group_sell",
        tint: "sb-tile--conversion",
        settings: ["discounts", "bundles", "loyalty", "free_gift", "cart_recovery", "finding", "kids_sizes", "booking"],
    },
    {
        id: "deliver",
        icon: Truck,
        labelKey: "settings_group_deliver",
        tint: "sb-tile--trust",
        settings: ["shipping", "delivery_times", "order_status"],
    },
    {
        id: "tools",
        icon: Wrench,
        labelKey: "settings_group_tools",
        tint: "sb-tile--hero",
        settings: ["health", "pixels", "versions", "scheduled", "segments", "experiments", "redirects"],
    },
];

/** What merchants call a screen when they don't know its name. */
const ALSO_CALLED: Partial<Record<SettingsSectionId, string>> = {
    brand_kit: "ألوان لون خط خطوط لوغو شعار colors fonts logo",
    nav: "قائمة منيو روابط menu links header",
    custom_pages: "صفحة جديدة page",
    single_product: "منتج واحد landing",
    template_updates: "قالب ثيم theme design",
    i18n: "لغة عربي انكليزي كردي ترجمة language translate",
    discounts: "خصم خصومات كوبون كود coupon promo sale",
    bundles: "عرض باقة حزمة خصم offer pack",
    loyalty: "نقطة نقاط ولاء دعوة صديق points referral",
    free_gift: "هدية هدايا عرض gift offer",
    cart_recovery: "سلة متروكة واتساب abandoned whatsapp",
    kids_sizes: "قياس مقاس تغليف هدية size wrap",
    booking: "حجز موعد دوام ساعات appointment",
    shipping: "توصيل شحن أجور سعر محافظة delivery fee shipping",
    delivery_times: "توصيل وقت موعد ساعة delivery time",
    order_status: "تتبع رسالة حالة الطلب tracking message",
    health: "مشاكل فحص نواقص check problems",
    pixels: "بكسل فيسبوك تيك توك ميتا إعلان facebook tiktok meta ads",
    versions: "نسخة قديمة رجوع استرجاع history restore undo",
    scheduled: "جدولة موعد وقت schedule",
    segments: "زباين جمهور فئة audience customers",
    experiments: "تجربة اختبار test",
    redirects: "رابط قديم تحويل link url",
};

/** Arabic typed without its marks and hamza finds the same words. */
function plain(text: string): string {
    return text
        .toLowerCase()
        .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
        .replace(/[أإآ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/ة/g, "ه")
        .trim();
}

/** The screens a search finds, those whose name matches first. */
export function findSettings(
    query: string,
    labelOf: (id: SettingsSectionId) => { en: string; ar: string; ku: string },
): SettingsSectionId[] {
    const wanted = plain(query);
    if (!wanted) return [];
    const byName: SettingsSectionId[] = [];
    const byWord: SettingsSectionId[] = [];
    for (const id of SETTINGS_GROUPS.flatMap((g) => g.settings)) {
        if (Object.values(labelOf(id)).some((name) => plain(name).includes(wanted))) byName.push(id);
        else if (plain(ALSO_CALLED[id] ?? "").includes(wanted)) byWord.push(id);
    }
    return [...byName, ...byWord];
}

const groupOf = (id: SettingsSectionId | null | undefined): SettingsGroup | undefined =>
    id ? SETTINGS_GROUPS.find((g) => g.settings.includes(id)) : undefined;

export interface SettingsRailProps {
    locale: LocaleCode;
    activeSettingId?: SettingsSectionId | null;
    badges?: Partial<Record<SettingsSectionId, number>>;
    labelOf: (id: SettingsSectionId) => { en: string; ar: string; ku: string };
    renderSetting: (id: SettingsSectionId) => React.ReactElement;
}

export function SettingsRail({
    locale,
    activeSettingId,
    badges,
    labelOf,
    renderSetting,
}: SettingsRailProps): React.ReactElement {
    const [picked, setPicked] = useState<SettingsGroupId>(groupOf(activeSettingId)?.id ?? "look");
    const [query, setQuery] = useState("");
    useEffect(() => {
        const group = groupOf(activeSettingId);
        if (group) setPicked(group.id);
    }, [activeSettingId]);

    const searching = query.trim() !== "";
    const found = useMemo(() => findSettings(query, labelOf), [query, labelOf]);
    const shown = searching ? found : (SETTINGS_GROUPS.find((g) => g.id === picked)?.settings ?? []);

    return (
        <div data-testid="settings-rail">
            <div className="relative mb-2.5">
                <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                />
                <input
                    type="text"
                    inputMode="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t(STRINGS.page_tree.settings_search, locale)}
                    aria-label={t(STRINGS.page_tree.settings_search, locale)}
                    data-testid="settings-search"
                    className="h-9 w-full rounded-lg border border-(--card-border) bg-background px-8 text-left text-[13px] text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary/25"
                />
                {searching ? (
                    <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label={t(STRINGS.page_tree.settings_search_clear, locale)}
                        data-testid="settings-search-clear"
                        className="absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-black/5 hover:text-foreground"
                    >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                ) : null}
            </div>

            <div className="mb-2 grid grid-cols-4 gap-1.5" role="group" aria-label={t(STRINGS.page_tree.settings_heading, locale)}>
                {SETTINGS_GROUPS.map((group) => {
                    const Icon = group.icon;
                    const on = !searching && group.id === picked;
                    const live = group.settings.reduce((n, id) => n + (badges?.[id] ?? 0), 0);
                    return (
                        <button
                            key={group.id}
                            type="button"
                            data-testid={`settings-group-${group.id}`}
                            aria-pressed={on}
                            onClick={() => {
                                setPicked(group.id);
                                setQuery("");
                            }}
                            className={cn(
                                "relative flex flex-col items-center gap-1 rounded-xl px-1 pb-1.5 pt-2 text-[11px] font-semibold leading-tight",
                                group.tint,
                                on ? "outline-2 outline-current" : "opacity-75 hover:opacity-100",
                            )}
                        >
                            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                            <span className="max-w-full truncate">{t(STRINGS.page_tree[group.labelKey], locale)}</span>
                            {live > 0 ? (
                                <span
                                    data-testid={`settings-group-${group.id}-live`}
                                    className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-bold leading-none tabular-nums text-white"
                                >
                                    {live}
                                </span>
                            ) : null}
                        </button>
                    );
                })}
            </div>

            {/* Room for the longest group (7 rows), so the tiles stay put. */}
            <ul data-testid="settings-list" className="min-h-[264px] space-y-0.5">
                {shown.map((id) => renderSetting(id))}
                {searching && found.length === 0 ? (
                    <li
                        role="status"
                        data-testid="settings-search-empty"
                        className="px-2.5 py-6 text-center! text-[13px] text-muted-foreground"
                    >
                        {t(STRINGS.page_tree.settings_search_empty, locale)}
                    </li>
                ) : null}
            </ul>
        </div>
    );
}
