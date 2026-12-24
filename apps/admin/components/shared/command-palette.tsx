"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { m, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Search, ArrowRight } from "lucide-react";
import { menuLabel, menuPages } from "@/lib/admin-menu";
import { MENU_ICONS } from "@/components/layout/menu-icons";
import { EASE_CHROME } from "@/lib/animation-constants";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import type { AdminRole } from "@/types/admin";

interface CommandItem {
  id: string;
  label: string;
  sublabel?: string;
  /** The names it is found by: both languages, so "trials" finds «التجارب». */
  words: string;
  icon: React.ReactNode;
  action: () => void;
  category: "page" | "action";
}

/** Every page on the menu that `role` may open, under the place it sits in, in the menu's own words. */
function pagesFor(role: AdminRole | null, lang: ConsoleLang) {
  return menuPages(role).map((page) => {
    const { href, section } = page;
    const label = menuLabel(page, lang);
    const place = menuLabel(section, lang);
    const Icon = MENU_ICONS[section.icon];
    return {
      id: href,
      label,
      sublabel: label === place ? undefined : place,
      words: [page.label, page.labelAr, section.label, section.labelAr].join("\n").toLowerCase(),
      icon: <Icon className="w-4 h-4" />,
      href,
      category: "page" as const,
    };
  });
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Build items with router-aware actions
  const { role } = useAdminAuth();
  const lang = useConsoleLang();
  const t = useT();
  const items = useMemo(() => {
    return pagesFor(role, lang).map(({ href, ...page }): CommandItem => ({
      ...page,
      action: () => {
        router.push(href);
        onClose();
      },
    }));
  }, [router, onClose, role, lang]);

  // Filter items by query
  const filtered = useMemo(() => {
    if (!query.trim()) return items;
    const q = query.trim().toLowerCase();
    return items.filter((item) => item.words.includes(q));
  }, [items, query]);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
      } else if (e.key === "Escape") {
        onClose();
      }
    },
    [filtered, selectedIndex, onClose],
  );

  // Reset selection when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[200] bg-black/30 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Palette */}
          <m.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ duration: 0.2, ease: EASE_CHROME }}
            lang={lang}
            className="fixed top-[20%] left-1/2 -translate-x-1/2 z-[201] w-full max-w-lg"
          >
            <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl shadow-2xl overflow-hidden">
              {/* Search Input */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--card-border)]">
                <Search className="w-4 h-4 text-foreground/70 shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t("Go to a page", "روح لصفحة")}
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-foreground/65 outline-none"
                />
                <kbd className="text-xs text-foreground/70 bg-foreground/5 px-1.5 py-0.5 rounded font-mono">
                  ESC
                </kbd>
              </div>

              {/* Results */}
              <div className="max-h-[336px] overflow-y-auto py-2">
                {filtered.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-foreground/70">
                    {t("No page called", "ماكو صفحة اسمها")} <bdi className="font-semibold text-foreground">{query.trim()}</bdi>.{" "}
                    {t("To find a shop or an order, use the search at the top.", "حتى تلكى متجر أو طلب، استعمل البحث اللي فوك.")}
                  </p>
                ) : (
                  filtered.map((item, i) => (
                    <button
                      key={item.id}
                      onClick={item.action}
                      onMouseEnter={() => setSelectedIndex(i)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        i === selectedIndex
                          ? "bg-foreground/5 text-foreground"
                          : "text-foreground/70 hover:bg-foreground/[0.02]"
                      }`}
                    >
                      <span className="text-foreground/70">{item.icon}</span>
                      <span className="name-dir min-w-0 flex-1 truncate text-sm font-medium text-foreground" title={item.label}>{item.label}</span>
                      {item.sublabel && <span className="shrink-0 text-xs text-foreground/70">{item.sublabel}</span>}
                      <ArrowRight className={`w-3.5 h-3.5 shrink-0 text-foreground/70 ${i === selectedIndex ? "" : "invisible"}`} />
                    </button>
                  ))
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--card-border)] bg-foreground/[0.02]">
                <div className="flex items-center gap-2 text-xs text-foreground/70">
                  <span>{t("Navigate", "تنقّل")}</span>
                  <kbd className="bg-foreground/5 px-1 py-0.5 rounded font-mono">↑↓</kbd>
                  <span>{t("Select", "اختار")}</span>
                  <kbd className="bg-foreground/5 px-1 py-0.5 rounded font-mono">↵</kbd>
                </div>
              </div>
            </div>
          </m.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);

  useKeyboardShortcuts([
    {
      key: "k",
      meta: true,
      handler: () => setIsOpen((v) => !v),
    },
  ]);

  return {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
  };
}
