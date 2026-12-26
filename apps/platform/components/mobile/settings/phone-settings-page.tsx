"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, SearchX, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { QuietLink } from "@/components/layout/quiet-link";
import { COMPUTER_FIELDS } from "@/components/mobile/shell/computer-fields";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { PhoneSearchField } from "@/components/mobile/shell/phone-search-field";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { ATTENTION_SECTION } from "@/components/settings/settings-nav";
import { useFocusSetting } from "@/hooks/use-focus-setting";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useSettingsAttention } from "@/hooks/use-settings-attention";
import { useAttentionWords, useSettingsStatus, type SettingsStatus } from "@/hooks/use-settings-status";
import { resolveSettingsSection, SECTION_PLAN_FEATURE, searchSettings, SETTINGS_GROUPS, SETTINGS_SECTIONS, settingsHref, type SettingsSectionId } from "@/lib/settings-sections";
import { cn } from "@/lib/utils";
import { SettingsOutline } from "./settings-outline";

// A section is opened from the list, so its code comes then.
const SectionScreen = dynamic(
    () => import("@/components/settings/section-screens").then(({ SECTION_SCREENS }) => ({
        default: function Screen({ section }: { section: SettingsSectionId }) {
            const Shown = SECTION_SCREENS[section];
            return <Shown />;
        },
    })),
    { loading: () => <SettingsOutline /> },
);

const CARD = "divide-y divide-(--card-border)/60 overflow-hidden rounded-[24px] bg-(--card-bg)";

/** Settings on a phone: a list that says what each part holds, and one screen per part. */
export function PhoneSettingsPage() {
    const query = useSearchParams();
    const { section, focus } = resolveSettingsSection(query.get("section"));
    return section === "overview" ? <SettingsList /> : <Section key={section} section={section} focus={query.get("focus") ?? focus} />;
}

function Section({ section, focus }: { section: SettingsSectionId; focus: string | null }) {
    const screen = useRef<HTMLDivElement>(null);
    useFocusSetting(screen, section, focus);
    // The top bar says the section's name (lib/phone-app.ts phoneView), so its own title only stands for a screen reader.
    return (
        <div>
            <div ref={screen} dir={useTextDir()} data-testid="phone-settings-section" className={cn(COMPUTER_FIELDS, "px-4 pb-8 pt-1 [&_h2.text-2xl]:sr-only [&_button:not([role=switch])]:min-h-11")}>
                <SectionScreen section={section} />
            </div>
        </div>
    );
}

function SettingsList() {
    const { t } = useLanguage();
    const attention = useSettingsAttention();
    const wordsOf = useAttentionWords();
    const status: Partial<Record<SettingsSectionId, SettingsStatus>> = useSettingsStatus(attention);
    const [query, setQuery] = useState("");
    const found = useMemo(() => searchSettings(query, t), [query, t]);
    const flagged = new Set(attention.map((item) => ATTENTION_SECTION[item.kind]));
    // The messages' line is about the reminder alone, so it says so.
    const lineOf = (id: SettingsSectionId) => {
        const value = status[id]?.value ?? undefined;
        return id === "messages" && value ? `${t("settings.orders.reminder")}: ${value}` : value;
    };
    const titleOf = (id: SettingsSectionId) => t(SETTINGS_SECTIONS.find((section) => section.id === id)?.title ?? "");

    return (
        <div dir={useTextDir()} data-testid="phone-settings" className={cn(balooArabic.variable, "space-y-6 px-4 pb-8 pt-1")}>
            <PhoneSearchField value={query} onChange={setQuery} placeholder={t("settings.page.search")} clearLabel={t("settings.page.clearSearch")} />
            {query.trim() ? (
                found.length === 0
                    ? <PhoneEmpty name="settings-search" icon={SearchX} title={t("settings.page.noResults", { q: query.trim() })} />
                    : <div className={CARD}>{found.map((entry) => <Row key={entry.focus} href={settingsHref(entry.section, entry.focus)} icon={SETTINGS_SECTION_ICONS[entry.section]} title={t(entry.label)} says={titleOf(entry.section)} />)}</div>
            ) : (
                <>
                    {attention.length > 0 && (
                        <ul className="space-y-2" aria-label={t("settings.overview.attention")}>
                            {attention.map((item) => {
                                const { title, detail, action, href } = wordsOf(item);
                                return (
                                    <li key={item.kind}>
                                        <QuietLink href={href} className="flex min-h-[76px] items-center gap-3 rounded-[24px] bg-[#ffd29a]/35 p-3 text-foreground active:scale-[0.99] dark:bg-[#ffd29a]/12">
                                            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ffd29a] text-[#1d1715]"><AlertTriangle className="h-5 w-5" /></span>
                                            <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold leading-snug">{title}</span><span className="block text-[14px] leading-snug text-(--foreground-muted)">{detail}</span></span>
                                            <span className="shrink-0 rounded-full bg-foreground px-4 py-2.5 text-[14px] font-bold text-background">{action}</span>
                                        </QuietLink>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {SETTINGS_GROUPS.map((group) => (
                        <section key={group.id} aria-labelledby={`phone-settings-${group.id}`} className="space-y-2.5">
                            <h2 id={`phone-settings-${group.id}`} className={cn(PHONE_DISPLAY, "px-1 text-[20px] font-bold leading-tight text-foreground")}>{t(group.title)}</h2>
                            <div className={CARD}>
                                {SETTINGS_SECTIONS.filter((section) => section.group === group.id).map(({ id, title }) => {
                                    const feature = SECTION_PLAN_FEATURE[id];
                                    return <Row key={id} href={settingsHref(id)} icon={SETTINGS_SECTION_ICONS[id]} title={t(title)} says={lineOf(id)} waits={status[id]?.value === null} needs={flagged.has(id)} lock={feature && <PlanTabLock feature={feature} />} />;
                                })}
                            </div>
                        </section>
                    ))}
                </>
            )}
        </div>
    );
}

interface RowProps {
    href: string;
    icon: LucideIcon;
    title: string;
    says?: string;
    /** What it holds is still being read. */
    waits?: boolean;
    /** Something in it needs the shop. */
    needs?: boolean;
    lock?: React.ReactNode;
}

function Row({ href, icon: Icon, title, says, waits = false, needs = false, lock }: RowProps) {
    const { language } = useLanguage();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;
    return (
        <QuietLink href={href} className="flex min-h-[72px] items-center gap-3 px-3.5 py-3 text-foreground active:bg-foreground/[0.04]">
            <span aria-hidden="true" className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground/[0.06]">
                <Icon className="h-5 w-5" />
                {needs && <span className="absolute end-0 top-0 h-3 w-3 rounded-full border-2 border-(--card-bg) bg-[#d91f36]" />}
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[17px] font-bold leading-snug">{title}{lock}</span>
                {says && <span className="text-page-side line-clamp-1 text-[14px] leading-snug text-(--foreground-muted)" dir="auto">{says}</span>}
                {waits && <span aria-hidden="true" className="mt-1.5 block h-3 w-36 rounded-full bg-foreground/[0.07]" />}
            </span>
            <Chevron className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
        </QuietLink>
    );
}
