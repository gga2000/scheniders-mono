"use client";

import { Suspense, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Settings } from "lucide-react";
import { useFocusSetting, scrollPane } from "@/hooks/use-focus-setting";
import { useLanguage } from "@/hooks/use-language";
import { useSettingsAttention } from "@/hooks/use-settings-attention";
import { settingsHref, resolveSettingsSection, type SettingsSectionId } from "@/lib/settings-sections";
import { SECTION_SCREENS } from "@/components/settings/section-screens";
import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsPage() {
    return (
        <Suspense fallback={null}>
            <SettingsPageContent />
        </Suspense>
    );
}

function SettingsPageContent() {
    const params = useSearchParams();
    const router = useRouter();
    const { t } = useLanguage();
    const attention = useSettingsAttention();
    const main = useRef<HTMLDivElement>(null);

    const resolved = resolveSettingsSection(params.get("section"));
    const section = resolved.section;
    const focus = params.get("focus") ?? resolved.focus;
    useFocusSetting(main, section, focus);

    const open = (next: SettingsSectionId, nextFocus?: string) => {
        router.replace(settingsHref(next, nextFocus), { scroll: false });
        if (next !== section && main.current) scrollPane(main.current).scrollTo({ top: 0 });
    };

    const Screen = SECTION_SCREENS[section];

    return (
        <div className="flex h-[calc(100vh-4rem)] flex-col bg-background">
            <div className="flex shrink-0 items-center gap-3 px-6 py-4 max-md:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-(--ink) dark:bg-white/10">
                    <Settings className="h-5 w-5 text-white" />
                </div>
                <h1 className="text-xl font-bold leading-tight text-foreground">{t("settings.page.title")}</h1>
            </div>

            {/* Under 1280 the list sits on top as buttons, so a section gets the whole width. */}
            <div className="flex flex-1 gap-5 overflow-hidden px-6 pb-6 max-xl:flex-col max-xl:overflow-y-auto">
                <div className="w-64 shrink-0 overflow-y-auto pb-2 max-xl:w-full max-xl:overflow-visible max-xl:pb-0">
                    <SettingsNav active={section} attention={attention} onOpen={open} />
                </div>
                <div ref={main} className="page-grid min-w-0 flex-1 overflow-y-auto max-xl:flex-none max-xl:overflow-visible">
                    <div key={section} className="mx-auto w-full max-w-5xl animate-in fade-in duration-200">
                        <Screen />
                    </div>
                </div>
            </div>
        </div>
    );
}
