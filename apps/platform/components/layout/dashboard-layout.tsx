"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, Suspense } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { TopBar } from "./global-search";
import { useIsMobile } from "@/hooks/use-mobile";
import { setSidebarCollapsed, useHydrated, useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";
import { cn } from "@/lib/utils";
import { PageGuard } from "@/components/auth/role-guard";
import { AppPhoneLine } from "@/components/android/app-phone-line";
import { TrialBanner } from "@/components/billing/trial-banner";
import { TenantPausedBanner } from "@/components/billing/tenant-paused-banner";
import { PasswordReminderBanner } from "@/components/auth/password-reminder-banner";
import { BillingLockGate } from "@/components/billing/billing-lock-gate";
import { ComputerSetupGate } from "@/components/computer-setup/computer-setup-gate";
import { AmbientBackdrop } from "./ambient-backdrop";
import { usePageTabTitle } from "@/hooks/use-page-tab-title";
import { useJustChanged } from "@/hooks/use-just-changed";
import { noteOpened } from "@/lib/usual-pages";
import { PhonePageGate } from "@/components/mobile/shell/phone-page-gate";
import { hidesPhoneTabBar } from "@/lib/phone-app";

// The phone app's bottom bar (lib/phone-app.ts). Only phones render it, so the
// computer view never downloads it.
const PhoneTabBar = dynamic(() => import("@/components/mobile/shell/phone-tab-bar").then((m) => ({ default: m.PhoneTabBar })), { ssr: false });

// Sidebar state context — lets child pages know if the sidebar is expanded
const SidebarContext = createContext<{ sidebarExpanded: boolean; setMobileMenuOpen?: (open: boolean) => void }>({ sidebarExpanded: false });
export function useSidebar() { return useContext(SidebarContext); }

export function DashboardLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    usePageTabTitle();
    // The menu keeps the pages this device opens ready ahead of a click.
    useEffect(() => { if (pathname) noteOpened(pathname); }, [pathname]);
    // The first page shows at once; pages opened from it fade in.
    const moved = useJustChanged(pathname);
    // The saved preference, server-safe (hooks/use-sidebar-collapsed.ts). The
    // sidebar is keyed on `hydrated` so the saved state replaces the server's
    // default by a fresh mount, not by an animation on every page load.
    const isCollapsed = useSidebarCollapsed();
    const hydrated = useHydrated();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const isMobile = useIsMobile();
    // Living dot backdrop: the orders list only, for now.
    const ambient = pathname === "/orders";

    const handleSetMobileMenuOpen = useCallback((open: boolean) => {
        setMobileMenuOpen(open);
    }, []);

    /* eslint-disable react-hooks/set-state-in-effect -- closes the mobile menu when the screen grows past mobile */
    useEffect(() => {
        if (!isMobile && mobileMenuOpen) {
            setMobileMenuOpen(false);
        }
    }, [isMobile, mobileMenuOpen]);
    /* eslint-enable react-hooks/set-state-in-effect */

    // Check if we are on an auth page
    const isAuthPage = pathname?.startsWith('/login') ||
        pathname?.startsWith('/forgot-password') ||
        pathname?.startsWith('/reset-password') ||
        pathname?.startsWith('/signup') ||
        pathname?.startsWith('/join/') ||
        pathname?.startsWith('/pair/') ||
        pathname?.startsWith('/landing') ||
        pathname?.startsWith('/legal/') ||
        // The Android app's install page: opened from a QR on a phone that may not be signed in.
        pathname === '/android';

    if (isAuthPage) {
        return (
            <div className="min-h-screen bg-background text-foreground">
                <div key={pathname}>
                    {children}
                </div>
            </div>
        );
    }

    // UX-21: the store-builder editor gets the full viewport — no OMS
    // sidebar/top bar double-chrome around a screen that has its own
    // toolbar and back-navigation. Billing banners stay: they gate
    // whether the store can operate at all. `children` still carries
    // everything the root layout mounts beside the page (ChatRuntime).
    // The shop till is the same: a full-screen selling console.
    // The till's customer screen faces shoppers: no banners, nothing but the screen.
    if (pathname === "/till/customer") {
        return <PageGuard>{children}</PageGuard>;
    }
    const isImmersivePage = pathname?.startsWith("/store/edit") || pathname === "/till";
    // A new shop's owner on a phone sets up on a computer first
    // (lib/computer-setup-gate.ts): ComputerSetupGate shows that screen in
    // place of the app until the basics are done. Everyone else: the app.
    if (isImmersivePage) {
        // `data-fills-window`: these pages scroll inside themselves, so the
        // guide's cards add no room under them (guide-room.ts). That room made
        // the editor slide up and hid its publish bar.
        return (
            <ComputerSetupGate>
            <PageGuard>
                <div data-fills-window="" className="flex h-screen flex-col bg-background text-foreground">
                    <div className="shrink-0">
                        <TrialBanner />
                        <TenantPausedBanner />
                    </div>
                    <div key={pathname} className="min-h-0 flex-1">
                        <BillingLockGate>
                            <PhonePageGate pathname={pathname ?? ""} isPhone={isMobile}>{children}</PhonePageGate>
                        </BillingLockGate>
                    </div>
                </div>
            </PageGuard>
            </ComputerSetupGate>
        );
    }

    // Full-screen phone pages (the photo page's shutter) keep the bottom edge for themselves.
    const phoneBar = isMobile && !hidesPhoneTabBar(pathname ?? "");

    const getMainMargin = () => {
        if (!hydrated) return "0px";
        if (isMobile) return "0px";
        return isCollapsed ? "88px" : "272px";
    };

    // The guard wraps the page only: the sidebar already lists just the links
    // this member may open, so it and the top bar paint at once while a
    // restricted page waits for the member's role (audit R2 speed #3).
    return (
        <ComputerSetupGate>
        <SidebarContext.Provider value={{ sidebarExpanded: !isCollapsed && !isMobile, setMobileMenuOpen: handleSetMobileMenuOpen }}>
            {/* `isolate` gives the backdrop its own stacking floor: at -z-10 it paints
                above this root's background and below everything else. */}
            <div className={cn("flex min-h-screen bg-background text-foreground", ambient && "ambient-page isolate")}>
                {ambient && <AmbientBackdrop />}
                {isMobile && mobileMenuOpen && (
                    <div
                        className="mobile-overlay active"
                        onClick={() => handleSetMobileMenuOpen(false)}
                    />
                )}

                <Suspense fallback={<div className={cn("shrink-0 transition-all duration-500", isCollapsed ? "w-[88px]" : "w-[272px]")} />}>
                    <Sidebar
                        key={hydrated ? "client" : "server"}
                        collapsed={isCollapsed}
                        setCollapsed={setSidebarCollapsed}
                        isMobile={isMobile}
                        mobileMenuOpen={mobileMenuOpen}
                        setMobileMenuOpen={handleSetMobileMenuOpen}
                    />
                </Suspense>

                <main
                    className={cn(
                        "flex-1 min-w-0 transition-all duration-500 ease-in-out"
                    )}
                    style={{
                        marginLeft: getMainMargin(),
                        // Room for the phone app's bottom bar; a computer has none.
                        paddingBottom: phoneBar ? "calc(var(--mobile-nav-height) + var(--safe-area-bottom))" : "0",
                        // Exposes the sidebar offset to the sticky header so its
                        // surface can bleed full-width behind the floating sidebar.
                        ["--app-sidebar-gutter" as string]: getMainMargin(),
                    }}
                >
                    <TrialBanner />
                    <TenantPausedBanner />
                    <PasswordReminderBanner />
                    <AppPhoneLine />
                    {/* On a phone every place is in the bottom bar or its More tab, so the
                        top bar has no menu button; the phone Orders page still opens the
                        drawer from its own bar. */}
                    <TopBar isMobile={isMobile} />

                    <div key={pathname} className={cn("max-w-[1800px] mx-auto", moved && "motion-page-in")}>
                        <PageGuard>
                            <BillingLockGate>
                                <PhonePageGate pathname={pathname ?? ""} isPhone={isMobile}>{children}</PhonePageGate>
                            </BillingLockGate>
                        </PageGuard>
                    </div>
                </main>
                {phoneBar && <PhoneTabBar />}
            </div>
        </SidebarContext.Provider>
        </ComputerSetupGate>
    );
}
