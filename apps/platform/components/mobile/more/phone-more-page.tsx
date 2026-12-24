"use client";

import { CalendarClock, ChevronLeft, ChevronRight, Gift, LogOut, Monitor, PackageOpen, ScanBarcode, Settings, Store, Truck, Users, UsersRound, Wallet } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { QuietLink } from "@/components/layout/quiet-link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useAuth } from "@/hooks/use-auth";
import { useIsBookingStore } from "@/hooks/use-bookings";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";
import { useTenant } from "@/hooks/use-tenant";
import { COMPUTER_TOOL_KEYS } from "@/lib/phone-app";
import { canAccessRoute } from "@/lib/route-permissions";

const PairCodeScanner = dynamic(() => import("@/components/computer-setup/pair-code-scanner").then((m) => ({ default: m.PairCodeScanner })), { ssr: false });

type Tile = { href: string; labelKey: string; icon: ComponentType<{ className?: string; strokeWidth?: number }>; show?: boolean };

/**
 * The phone app's More tab: every phone tool that is not in the bottom bar as
 * one big tile, the computer tools named but not offered, and the account.
 */
export function PhoneMorePage() {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { user, profile, role, permissions, signOut } = useAuth();
    const { data: tenant } = useTenant();
    const shop = useTenantBrand();
    const prime = usePrimeConnection();
    const bookingStore = useIsBookingStore();
    const [scanning, setScanning] = useState(false);
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;

    const tiles: Tile[] = [
        { href: "/customers", labelKey: "nav.customers", icon: Users },
        { href: "/returns/scan", labelKey: "phone.more.returnsScan", icon: ScanBarcode },
        { href: "/returns", labelKey: "phone.more.returns", icon: PackageOpen },
        { href: "/finances", labelKey: "phone.more.money", icon: Wallet },
        { href: "/prime", labelKey: "nav.prime", icon: Truck, show: prime.connected },
        { href: "/store", labelKey: "phone.more.myStore", icon: Store },
        { href: "/offers", labelKey: "nav.offers", icon: Gift },
        { href: "/bookings", labelKey: "nav.bookings", icon: CalendarClock, show: bookingStore },
        { href: "/team", labelKey: "nav.team", icon: UsersRound },
        { href: "/settings", labelKey: "phone.more.settings", icon: Settings },
    ].filter((tile) => tile.show !== false && canAccessRoute(tile.href, role, permissions));

    const name = profile?.display_name || user?.email || "";

    return (
        <div data-testid="phone-more" dir={dir} className="space-y-6 px-4 pb-6 pt-2">
            <h1 className="text-[28px] font-bold leading-tight text-foreground">{t("phone.more.title")}</h1>

            <section className="flex items-center gap-3 rounded-3xl bg-[var(--card-bg)] p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--nav-accent)] text-lg font-bold text-[var(--nav-accent-fg)]">
                    {name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold text-foreground">{shop.name ?? name}</p>
                    <p className="truncate text-sm text-[var(--foreground-muted)]">
                        <bdi>{name}</bdi>
                        {tenant?.display_id != null && <bdi className="tabular-nums"> · #{tenant.display_id}</bdi>}
                    </p>
                </div>
            </section>

            <section aria-labelledby="phone-more-tools" className="space-y-3">
                <h2 id="phone-more-tools" className="px-1 text-sm font-bold text-[var(--foreground-muted)]">{t("phone.more.tools")}</h2>
                <div className="grid grid-cols-2 gap-3">
                    {tiles.map(({ href, labelKey, icon: Icon }) => (
                        <QuietLink
                            key={href}
                            href={href}
                            data-guide={`nav-${href.slice(1)}`}
                            className="flex min-h-[92px] flex-col justify-between rounded-3xl bg-[var(--card-bg)] p-4 text-base font-bold text-foreground active:scale-[0.98]"
                        >
                            <Icon className="h-6 w-6" strokeWidth={1.9} />
                            {t(labelKey)}
                        </QuietLink>
                    ))}
                </div>
            </section>

            <section aria-labelledby="phone-more-computer" className="space-y-3">
                <div className="px-1">
                    <h2 id="phone-more-computer" className="text-sm font-bold text-[var(--foreground-muted)]">{t("phone.more.onComputer")}</h2>
                    <p className="text-sm text-[var(--foreground-muted)]">{t("phone.more.onComputerBody")}</p>
                </div>
                <ul className="flex flex-wrap gap-2">
                    {COMPUTER_TOOL_KEYS.map((key) => (
                        <li key={key} className="rounded-full border border-dashed border-[var(--card-border)] px-3.5 py-2 text-sm font-medium text-[var(--foreground-muted)]">
                            {t(key)}
                        </li>
                    ))}
                </ul>
                <button
                    type="button"
                    onClick={() => setScanning(true)}
                    className="flex w-full items-center gap-3 rounded-3xl bg-foreground p-4 text-start text-background active:scale-[0.98]"
                >
                    <Monitor className="h-6 w-6 shrink-0" strokeWidth={1.9} />
                    <span className="min-w-0 flex-1">
                        <span className="block text-base font-bold">{t("phone.more.continueTitle")}</span>
                        <span className="block text-sm opacity-75">{t("phone.more.continueBody")}</span>
                    </span>
                    <Chevron className="h-5 w-5 shrink-0 opacity-75" />
                </button>
            </section>

            <section className="divide-y divide-[var(--card-border)] rounded-3xl bg-[var(--card-bg)]">
                <div className="flex min-h-[60px] items-center justify-between px-4">
                    <span className="text-base font-medium text-foreground">{t("phone.more.language")}</span>
                    <LanguageToggle />
                </div>
                <div className="flex min-h-[60px] items-center justify-between px-4">
                    <span className="text-base font-medium text-foreground">{t("phone.more.theme")}</span>
                    <ThemeToggle />
                </div>
                <button
                    type="button"
                    onClick={async () => { await signOut(); router.push("/login"); }}
                    className="flex min-h-[60px] w-full items-center gap-3 px-4 text-base font-semibold text-rose-600"
                >
                    <LogOut className="h-5 w-5" />
                    {t("nav.logout")}
                </button>
            </section>

            {scanning && <PairCodeScanner onClose={() => setScanning(false)} />}
        </div>
    );
}
