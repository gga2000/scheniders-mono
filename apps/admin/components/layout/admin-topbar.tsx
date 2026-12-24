"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { Sun, Moon, Menu, Shield } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { NotificationBell } from "./bell/notification-bell";
import { FindAnything } from "./find-anything";
import { FrameLangSwitch } from "./frame-lang-switch";
import { usePageHeader } from "@/store/use-page-header";
import { pageTitle as menuPageTitle } from "@/lib/admin-menu";
import { roleLabel } from "@/lib/admin-access";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";

/** A tab name in both languages. */
export type PageName = Readonly<Record<ConsoleLang, string>>;

interface AdminTopbarProps {
  user: { email: string; full_name: string | null; avatar_url: string | null; role: string } | null;
  onMenuClick?: () => void;
  isMobile?: boolean;
  onOpenCommandPalette?: () => void;
  /** The tab's name when the address names no page (not-found), drawn in the first answer. */
  pageName?: PageName;
}

export function AdminTopbar({ user, onMenuClick, isMobile, onOpenCommandPalette, pageName }: AdminTopbarProps) {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const lang = useConsoleLang();
  const t = useT();

  // Each page names itself once, in its own heading (board n3). The top bar
  // names the browser tab only.
  const tab = usePageHeader((s) => s.tab);
  const pageTitle = menuPageTitle(pathname ?? "/", lang) ?? t("Admin", "الإدارة");

  // The browser tab says where you are, in the menu's words or the shop's name.
  // React puts this <title> in the document head, on the server and after every
  // change; the root layout sets none, so nothing writes over it.
  const tabTitle = `${tab ?? pageName?.[lang] ?? pageTitle} · Fermi Admin`;

  return (
    <header lang={lang} className="h-16 flex items-center justify-between px-6 gap-4">
      <title>{tabTitle}</title>
      {/* Left: mobile menu */}
      <div className="flex items-center gap-3">
        {isMobile && (
          <button
            onClick={onMenuClick}
            className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            aria-label={t("Open menu", "افتح القائمة")}
          >
            <Menu className="w-5 h-5 text-foreground" />
          </button>
        )}
      </div>

      {/* Center: one search for shops, orders and phones, on every page (package 4, idea 23). */}
      <div className="hidden md:flex flex-1 max-w-md mx-auto">
        <FindAnything onOpenCommandPalette={onOpenCommandPalette} />
      </div>

      {/* Right: language, notifications, theme toggle, user chip */}
      <div className="flex items-center gap-1">
        <FrameLangSwitch />
        <NotificationBell />
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="w-9 h-9 flex items-center justify-center rounded-xl text-foreground/70 hover:text-foreground hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          aria-label={t("Toggle theme", "بدّل الفاتح والغامق")}
        >
          {/* The server does not know the saved theme; the dark class on <html>
              is set before paint, so CSS picks the icon and the first render
              matches the server's. */}
          <Sun className="w-[18px] h-[18px] hidden dark:block" />
          <Moon className="w-[18px] h-[18px] dark:hidden" />
        </button>

        {user && (
          <>
            <div className="w-px h-6 bg-[var(--card-border)] mx-1.5" />
            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex flex-col items-end leading-tight">
                <span className="text-[13px] font-semibold text-foreground name-dir truncate max-w-[160px]" title={user.full_name || user.email?.split("@")[0]}>
                  {user.full_name || user.email?.split("@")[0]}
                </span>
                {user.role && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)]">
                    <Shield className="w-2.5 h-2.5" strokeWidth={2.5} />
                    {roleLabel(user.role, lang)}
                  </span>
                )}
              </div>
              <div className="w-9 h-9 rounded-full bg-[#FBE38E] flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-[var(--primary)]/20 shadow-sm">
                {user.avatar_url ? (
                  <ThumbImg
                    size={32}
                    src={user.avatar_url}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[#1E1E1E] font-semibold text-xs">
                    {(user.full_name || user.email)?.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
