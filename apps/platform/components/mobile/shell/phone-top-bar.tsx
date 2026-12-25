"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { TrialChip } from "@/components/billing/trial-chip";
import { ChatTrigger } from "@/components/chat/chat-trigger";
import { DemoStoreChip } from "@/components/layout/demo-store-chip";
import { NotificationsDropdown } from "@/components/layout/notifications-dropdown";
import { SupportTrigger } from "@/components/support/support-trigger";
import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useWayBack } from "@/hooks/use-way-back";
import { baghdadHour } from "@/lib/analytics/dashboard-calculations";
import { greetingKey } from "@/lib/greeting";
import { PHONE_TABS, phonePlace } from "@/lib/phone-app";
import { cn } from "@/lib/utils";
import { PHONE_DISPLAY } from "./phone-look";

function onPageScroll(notify: () => void): () => void {
    window.addEventListener("scroll", notify, { passive: true });
    return () => window.removeEventListener("scroll", notify);
}

/** Home's title: the shop, under a line that greets the person. */
function ShopTitle() {
    const { t } = useLanguage();
    const { profile } = useAuth();
    const shop = useTenantBrand();
    const greeting = t(greetingKey(baghdadHour(new Date())));
    const person = profile?.display_name;
    return (
        <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] leading-tight text-[var(--foreground-muted)]">
                {person && person !== shop.name ? t("dashboard.greeting.withName", { greeting, name: person }) : greeting}
            </p>
            <h1 className={cn(PHONE_DISPLAY, "truncate text-[22px] font-bold leading-[1.25] text-foreground")}><bdi>{shop.name ?? ""}</bdi></h1>
        </div>
    );
}

/**
 * The phone's top bar: where you are, and the way back. A place of the bottom
 * bar wears its name big; any other page has a back arrow. The bell and help
 * stay at the far end, and the team chat once the shop has a team. Pages under
 * it do not repeat their name.
 */
export function PhoneTopBar() {
    const pathname = usePathname() ?? "";
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const place = phonePlace(pathname);
    const goBack = useWayBack(pathname, place.tab === null ? place.parent : "/dashboard");
    const scrolled = useSyncExternalStore(onPageScroll, () => window.scrollY > 0, () => false);
    const hasTeam = (useTenantMembers().data?.length ?? 0) > 1;
    const shop = useTenantBrand();
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const tab = place.tab === null ? undefined : PHONE_TABS.find((known) => known.tab === place.tab);
    const name = tab ? t(tab.labelKey) : place.tab === null && place.nameKey ? t(place.nameKey) : (shop.name ?? "");

    return (
        <header
            dir={dir}
            data-testid="phone-top-bar"
            data-scrolled={scrolled}
            // Plain, not frosted: a blur redrawn on every scrolled frame is what a cheap phone can't keep up with.
            className={cn(balooArabic.variable, "app-header")}
            style={{ background: "var(--background)", paddingTop: "var(--safe-area-top)" }}
        >
            <div className="flex h-(--mobile-header-height) items-center gap-2 pe-[max(0.75rem,var(--safe-area-right))] ps-[max(1rem,var(--safe-area-left))]">
                {place.tab === null && (
                    <button
                        type="button"
                        onClick={goBack}
                        aria-label={t("phone.bar.back")}
                        className="-ms-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/[0.08]"
                    >
                        <Back className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
                    </button>
                )}
                {place.tab === "home" ? (
                    <ShopTitle />
                ) : (
                    <h1 className={cn(PHONE_DISPLAY, "min-w-0 flex-1 truncate font-bold leading-[1.3] text-foreground", place.tab ? "text-[28px]" : "text-[21px]")}>{name}</h1>
                )}
                {place.tab !== null && (
                    <>
                        <TrialChip />
                        <DemoStoreChip />
                    </>
                )}
                <div className="flex shrink-0 items-center gap-1.5">
                    {hasTeam && <ChatTrigger />}
                    <NotificationsDropdown ownsTitleBadge />
                    <SupportTrigger />
                </div>
            </div>
        </header>
    );
}
