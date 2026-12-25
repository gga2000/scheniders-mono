"use client";

// =====================================================================
// SettingsRail — every settings screen, in four groups
// =====================================================================
// The rail's Settings block: a search box, four coloured group tiles, and
// the screens of the group picked. One group shows at a time, and only its
// list scrolls, so the tiles never move under the pointer. Opening a screen
// from anywhere (a link, the guide, store health) shows its group.
//
// The search looks at each screen's name in every language and at the words
// merchants use for it, across all four groups, however they spell them.
// =====================================================================

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Palette, Search, ShoppingBag, Truck, Wrench, X, type LucideIcon } from "lucide-react";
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
    brand_kit: "ألوان لون خط خطوط لوغو لوكو شعار ستايل ڕەنگ فۆنت لۆگۆ colors fonts logo",
    nav: "قائمة منيو مينيو روابط هيدر فوتر مینیو لینک menu links header footer",
    custom_pages: "صفحة جديدة page",
    single_product: "منتج واحد landing",
    template_updates: "قالب ثيم theme design",
    i18n: "لغة لغات عربي انكليزي إنجليزي كردي كوردي ترجمة زمان language translate",
    discounts: "خصم خصومات تخفيض تخفيضات تنزيلات عروض كوبون كود کۆپۆن داشکاندن coupon promo sale",
    bundles: "عرض باقة حزمة خصم offer pack",
    loyalty: "نقطة نقاط ولاء دعوة صديق خاڵ points referral",
    free_gift: "هدية هدايا عرض دیاری gift offer",
    cart_recovery: "سلة متروكة واتساب سەبەتە abandoned whatsapp",
    finding: "بحث إعلان إعلانات أسئلة گەڕان پرسیار search ads questions",
    kids_sizes: "قياس مقاس مقاسات تغليف هدية size wrap",
    booking: "حجز موعد دوام ساعات appointment",
    shipping: "توصيل شحن أجور أجرة سعر أسعار محافظة محافظات دليفري دلفري مجاني گەیاندن delivery fee shipping",
    delivery_times: "توصيل وقت موعد ساعة delivery time",
    order_status: "تتبع رسالة حالة الطلب tracking message",
    health: "مشاكل فحص نواقص check problems",
    pixels: "بكسل بيكسل إعلان إعلانات فيسبوك انستغرام تيك توك سناب كوكل ميتا ڕیکلام facebook instagram tiktok snapchat google meta ads",
    versions: "نسخة قديمة رجوع استرجاع history restore undo",
    scheduled: "جدولة موعد وقت schedule",
    segments: "زباين زبائن جمهور فئة کڕیار audience customers",
    experiments: "تجربة اختبار test",
    redirects: "رابط قديم تحويل link url",
};
/** The shop's address is not one of these screens: it is set on the Store page. */
const DOMAIN_CALLED = "دومين نطاق دۆمەین domain";

/** Letters one word is typed with in different ways: hamza or none, and the
 *  Kurdish and Persian ones on a keyboard set to another language. */
const ONE_LETTER: Record<string, string> = {
    أ: "ا", إ: "ا", آ: "ا",
    ى: "ي", ی: "ي", ێ: "ي",
    ة: "ه", ھ: "ه", ە: "ه",
    ک: "ك", گ: "ك",
    ۆ: "و", ڕ: "ر", ڵ: "ل",
};

function plain(text: string): string {
    return text
        .toLowerCase()
        .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
        .replace(/[أإآىیێةھەکگۆڕڵ]/g, (letter) => ONE_LETTER[letter] ?? letter);
}

/** Whether a text holds what was typed: every word of it, «ال» or none, or
 *  all of it with its spaces misplaced. */
function finder(query: string): ((text: string) => boolean) | null {
    const words = plain(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;
    const bare = words.map((w) => w.replace(/^ال(?=..)/, ""));
    const joined = words.join("");
    return (text) => {
        const held = plain(text);
        return bare.every((w) => held.includes(w)) || (joined.length >= 4 && held.replace(/\s+/g, "").includes(joined));
    };
}

/** The screens a search finds, those whose name matches first. */
export function findSettings(
    query: string,
    labelOf: (id: SettingsSectionId) => { en: string; ar: string; ku: string },
): SettingsSectionId[] {
    const finds = finder(query);
    if (!finds) return [];
    const byName: SettingsSectionId[] = [];
    const byWord: SettingsSectionId[] = [];
    for (const id of SETTINGS_GROUPS.flatMap((g) => g.settings)) {
        const names = Object.values(labelOf(id)).join(" ");
        if (finds(names)) byName.push(id);
        else if (finds(`${names} ${ALSO_CALLED[id] ?? ""}`)) byWord.push(id);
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
    const wantsDomain = found.length === 0 && finder(query)?.(DOMAIN_CALLED) === true;

    // Another list starts at its top; the open screen's row is in sight, by
    // the list's own scroll (scrollIntoView would move the editor round it).
    const list_ref = useRef<HTMLUListElement>(null);
    useEffect(() => {
        if (list_ref.current) list_ref.current.scrollTop = 0;
    }, [picked, searching]);
    useEffect(() => {
        const list = list_ref.current;
        const row = list?.querySelector('[aria-current="page"]');
        if (!list || !row) return;
        const box = list.getBoundingClientRect();
        const at = row.getBoundingClientRect();
        if (at.top < box.top) list.scrollTop -= box.top - at.top;
        else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom;
    }, [activeSettingId, picked]);
    const shown = searching ? found : (SETTINGS_GROUPS.find((g) => g.id === picked)?.settings ?? []);

    return (
        <div data-testid="settings-rail" className="flex min-h-0 flex-1 flex-col">
            <div className="relative mb-2.5 shrink-0">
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

            <div className="mb-2 grid shrink-0 grid-cols-4 gap-1.5" role="group" aria-label={t(STRINGS.page_tree.settings_heading, locale)}>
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

            <ul ref={list_ref} data-testid="settings-list" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                {shown.map((id) => renderSetting(id))}
                {wantsDomain ? (
                    <li>
                        <Link
                            href="/store"
                            data-testid="settings-search-domain"
                            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground/75 hover:bg-black/3 hover:text-foreground"
                        >
                            <span className="min-w-0 flex-1">{t(STRINGS.page_tree.settings_search_domain, locale)}</span>
                            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </Link>
                    </li>
                ) : searching && found.length === 0 ? (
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
