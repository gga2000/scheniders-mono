"use client";

import { Building2, CalendarClock, ChevronLeft, ChevronRight, Gift, LogOut, Monitor, PackageOpen, ScanBarcode, Settings, Store, Truck, Users, UsersRound, Wallet } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { PhoneLine, phoneRow } from "@/components/mobile/shell/phone-line";
import { INK_EDGE, PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { QuietLink } from "@/components/layout/quiet-link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useAuth } from "@/hooks/use-auth";
import { useIsBookingStore } from "@/hooks/use-bookings";
import { useOpening } from "@/hooks/use-first-text";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMayOpen } from "@/hooks/use-may-open";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";
import { useSellsWholesale, useTenant } from "@/hooks/use-tenant";
import { COMPUTER_TOOL_KEYS } from "@/lib/phone-app";
import { isAdminRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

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
    const { user, profile, role, signOut } = useAuth();
    const mayOpen = useMayOpen();
    const { data: tenant, isPending } = useTenant();
    const opening = useOpening(isPending);
    const shop = useTenantBrand();
    const prime = usePrimeConnection();
    // A shop not linked yet: an administrator links it on its page.
    const canLinkPrime = prime.checked && isAdminRole(role);
    const bookingStore = useIsBookingStore();
    const wholesale = useSellsWholesale();
    const [scanning, setScanning] = useState(false);
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;

    const tiles: Tile[] = [
        { href: "/customers", labelKey: "nav.customers", icon: Users },
        { href: "/returns?scan=1", labelKey: "phone.more.returnsScan", icon: ScanBarcode },
        { href: "/returns", labelKey: "phone.more.returns", icon: PackageOpen },
        { href: "/finances", labelKey: "phone.more.money", icon: Wallet },
        { href: "/wholesale/shops", labelKey: "nav.groupWholesale", icon: Building2, show: wholesale },
        { href: "/prime", labelKey: "nav.prime", icon: Truck, show: prime.connected || canLinkPrime },
        { href: "/store", labelKey: "phone.more.myStore", icon: Store },
        { href: "/offers", labelKey: "nav.offers", icon: Gift },
        { href: "/bookings", labelKey: "nav.bookings", icon: CalendarClock, show: bookingStore },
        { href: "/team", labelKey: "nav.team", icon: UsersRound },
        { href: "/settings", labelKey: "phone.more.settings", icon: Settings },
    ].filter((tile) => tile.show !== false && mayOpen(tile.href));

    const person = profile?.display_name || user?.email || "";

    return (
        <div data-testid="phone-more" dir={dir} className={cn(balooArabic.variable, "space-y-6 px-4 pb-6 pt-1")}>
            {/* Until the shop is read, the first text says whose this is (lib/boot/first-phone.ts). */}
            <section {...(opening && phoneRow("shop"))} className={cn(INK_EDGE, "flex items-center gap-4 rounded-[28px] p-5 text-white")} style={{ background: PHONE_LOOK.ink }}>
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full text-xl font-extrabold" style={{ background: PHONE_LOOK.gold, color: PHONE_LOOK.ink }}>
                    {opening ? <PhoneLine field="initial" /> : person.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                    <p className={cn(PHONE_DISPLAY, "flex text-[20px] font-bold leading-tight")}>
                        {opening ? <PhoneLine field="name" bar="empty:before:w-32" /> : <bdi className="truncate">{shop.name ?? person}</bdi>}
                    </p>
                    <p className="mt-0.5 flex gap-1.5 text-sm text-white/65">
                        {opening ? <PhoneLine field="person" bar="empty:before:w-24" /> : <bdi className="truncate">{person}</bdi>}
                        {opening ? <PhoneLine field="number" className="shrink-0 tabular-nums" /> : tenant?.display_id != null && <bdi className="shrink-0 tabular-nums">#{tenant.display_id}</bdi>}
                    </p>
                </div>
            </section>

            <section aria-labelledby="phone-more-tools" className="space-y-3">
                <h2 id="phone-more-tools" className="px-1 text-[15px] font-bold text-foreground">{t("phone.more.tools")}</h2>
                <div className="grid grid-cols-2 gap-3">
                    {tiles.map(({ href, labelKey, icon: Icon }) => (
                        <QuietLink
                            key={href}
                            href={href}
                            data-guide={`nav-${href.slice(1)}`}
                            className="flex min-h-[112px] flex-col justify-between rounded-[28px] bg-[var(--card-bg)] p-4 text-[17px] font-bold text-foreground active:scale-[0.98]"
                        >
                            <span className="grid h-11 w-11 place-items-center rounded-full bg-foreground/[0.06]">
                                <Icon className="h-[22px] w-[22px]" strokeWidth={2} />
                            </span>
                            {t(labelKey)}
                        </QuietLink>
                    ))}
                </div>
            </section>

            <section aria-labelledby="phone-more-computer" className="space-y-3">
                <div className="px-1">
                    <h2 id="phone-more-computer" className="text-[15px] font-bold text-foreground">{t("phone.more.onComputer")}</h2>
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
                    className="flex w-full items-center gap-3 rounded-[28px] p-5 text-start text-white active:scale-[0.98]"
                    style={{ background: PHONE_LOOK.red }}
                >
                    <Monitor className="h-6 w-6 shrink-0" strokeWidth={1.9} />
                    <span className="min-w-0 flex-1">
                        <span className={cn(PHONE_DISPLAY, "block text-[18px] font-bold leading-tight")}>{t("phone.more.continueTitle")}</span>
                        <span className="mt-0.5 block text-sm text-white/85">{t("phone.more.continueBody")}</span>
                    </span>
                    <Chevron className="h-5 w-5 shrink-0 opacity-75" />
                </button>
            </section>

            <section className="divide-y divide-[var(--card-border)] rounded-[28px] bg-[var(--card-bg)]">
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
