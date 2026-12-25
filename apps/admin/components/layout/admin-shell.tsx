"use client";

import React, {
  useState,
  useSyncExternalStore,
  useEffect,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import { LazyMotion, MotionConfig } from "framer-motion";
import { DEFAULT_TRANSITION } from "@scheniders/ui/motion";
import { AdminSidebar } from "./admin-sidebar";
import { AdminTopbar, type PageName } from "./admin-topbar";
import { AccessCheckNotice } from "./access-check-notice";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { ConsoleLangProvider, keepLangCookie, useMerchantsLang } from "@/lib/console-lang";
import { mayStopHeldWork } from "@/hooks/use-leave-guard";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";
import { readMenuCollapsed, writeMenuCollapsed } from "@/lib/menu-choice";
import { LazyPart, warmPart } from "@/components/shared/lazy-part";
import { useCommandPalette } from "@/hooks/use-command-palette";
import { WatchlistSync } from "@/components/merchants/watchlist-sync";
import { PageOpenCounter } from "./page-open-counter";

// ---------------------------------------------------------------------------
// AdminShell
// ---------------------------------------------------------------------------

/** The frame's animations (lib/motion-features.ts), fetched after the page. */
const loadMotionFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

/** The command list, fetched after the page too, so it is there when ⌘K asks for it. */
const loadCommandPalette = () => import("@/components/shared/command-palette").then((mod) => mod.CommandPalette);

/** The name a Google sign-in leaves in the user's metadata, if any. */
function metadataName(metadata: Record<string, unknown> | undefined): string | null {
  const name = metadata?.full_name;
  return typeof name === "string" && name ? name : null;
}

// ---------------------------------------------------------------------------
// Saved sidebar choice (browser storage, read without a hydration mismatch)
// ---------------------------------------------------------------------------

const sidebarListeners = new Set<() => void>();

function subscribeSidebar(listener: () => void) {
  sidebarListeners.add(listener);
  return () => {
    sidebarListeners.delete(listener);
  };
}

function setSidebarCollapsed(collapsed: boolean) {
  writeMenuCollapsed(collapsed);
  for (const listener of sidebarListeners) listener();
}

/**
 * The console's frame: the menu, the top bar with the search and the bell, and
 * the command list, in the language the person picked. The language stops at
 * the frame: a page that offers Arabic wraps itself, and a page written in
 * English only stays all English inside the Arabic frame.
 * `pageName` names the tab where the address names no page (app/not-found.tsx).
 */
export function AdminShell({ children, pageName }: { children: React.ReactNode; pageName?: PageName }) {
  const router = useRouter();
  const { user, profile, role, signOut } = useAdminAuth();
  const commandPalette = useCommandPalette();

  // The server renders the menu open; the saved choice is read once the page
  // is live. Reading it during the first render drew a different sidebar than
  // the server sent (React error 418) on every page load for anyone who had
  // changed it.
  const isCollapsed = useSyncExternalStore(subscribeSidebar, readMenuCollapsed, () => false);
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isMobile = useIsMobile();
  const [lang] = useMerchantsLang();

  // A language picked before the server was told of it: the next page comes in it.
  useEffect(keepLangCookie, []);
  useEffect(() => warmPart(loadCommandPalette), []);

  const handleSetMobileMenuOpen = useCallback((open: boolean) => {
    setMobileMenuOpen(open);
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isMobile && mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  }, [isMobile, mobileMenuOpen]);

  const handleSignOut = async () => {
    if (!mayStopHeldWork()) return;
    await signOut();
    router.push("/login");
  };

  const sidebarUser = user
    ? {
        email: user.email ?? "",
        full_name: profile?.display_name ?? metadataName(user.user_metadata) ?? null,
        avatar_url: profile?.avatar_url ?? null,
      }
    : null;

  const topbarUser = user
    ? {
        email: user.email ?? "",
        full_name: profile?.display_name ?? metadataName(user.user_metadata) ?? null,
        avatar_url: profile?.avatar_url ?? null,
        // The real admin-console role (super_admin / support_staff), NOT the
        // Supabase JWT role which is always "authenticated".
        role: role ?? "",
      }
    : null;

  return (
    <LazyMotion features={loadMotionFeatures}>
      <MotionConfig reducedMotion="user" transition={DEFAULT_TRANSITION}>
        <div className="flex min-h-screen bg-background text-foreground">
          <ConsoleLangProvider lang={lang}>
            <AdminSidebar
              collapsed={isCollapsed}
              setCollapsed={setSidebarCollapsed}
              isMobile={isMobile}
              mobileMenuOpen={mobileMenuOpen}
              setMobileMenuOpen={handleSetMobileMenuOpen}
              user={sidebarUser}
              onSignOut={handleSignOut}
            />
          </ConsoleLangProvider>

          {/*
            The room for the fixed menu is set in CSS, so the server's page
            already has it. It used to start at 0 and slide to 272px for half a
            second after every page load, pushing the whole page sideways. It
            slides only when someone opens or closes the menu. For staff who
            chose icons, data-admin-main takes the narrow room before the page
            comes alive (lib/menu-choice.ts).
          */}
          <main
            data-admin-main
            className={cn(
              "flex-1 min-w-0",
              isCollapsed ? "md:ml-[88px]" : "md:ml-[272px]",
              mounted && "transition-[margin-left] duration-500 ease-in-out",
            )}
          >
            <ConsoleLangProvider lang={lang}>
              <AdminTopbar
                user={topbarUser}
                onMenuClick={() => handleSetMobileMenuOpen(true)}
                isMobile={isMobile}
                onOpenCommandPalette={commandPalette.open}
                pageName={pageName}
              />
            </ConsoleLangProvider>

            <div className="max-w-[1800px] mx-auto">
              <ConsoleLangProvider lang={lang}>
                <AccessCheckNotice />
              </ConsoleLangProvider>
              {children}
            </div>
          </main>

          <ConsoleLangProvider lang={lang}>
            <LazyPart
              name="Command list"
              load={loadCommandPalette}
              when={commandPalette.isOpen}
              props={{ isOpen: commandPalette.isOpen, onClose: commandPalette.close }}
              onFail={commandPalette.close}
            />
          </ConsoleLangProvider>
          <WatchlistSync />
          <PageOpenCounter />
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
