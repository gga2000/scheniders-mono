"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { m, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Search, ArrowRight } from "lucide-react";
import { menuPages } from "@/lib/admin-menu";
import { MENU_ICONS } from "@/components/layout/menu-icons";
import { EASE_CHROME } from "@/lib/animation-constants";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import type { AdminRole } from "@/types/admin";

interface CommandItem {
  id: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  action: () => void;
  category: "page" | "action";
}

/** Every page on the menu that `role` may open, under the place it sits in, in the menu's own words. */
function pagesFor(role: AdminRole | null) {
  return menuPages(role).map(({ label, href, section }) => {
    const Icon = MENU_ICONS[section.icon];
    return {
      id: href,
      label,
      sublabel: label === section.label ? undefined : section.label,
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
  const items = useMemo(() => {
    return pagesFor(role).map(({ href, ...page }): CommandItem => ({
      ...page,
      action: () => {
        router.push(href);
        onClose();
      },
    }));
  }, [router, onClose, role]);

  // Filter items by query
  const filtered = useMemo(() => {
    if (!query.trim()) return items;
    const q = query.toLowerCase();
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sublabel?.toLowerCase().includes(q),
    );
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
                  placeholder="Go to a page"
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-foreground/65 outline-none"
                />
                <kbd className="text-xs text-foreground/70 bg-foreground/5 px-1.5 py-0.5 rounded font-mono">
                  ESC
                </kbd>
              </div>

              {/* Results */}
              <div className="max-h-[300px] overflow-y-auto py-2">
                {filtered.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-foreground/70">
                    No page called <span className="name-dir font-semibold text-foreground">{query.trim()}</span>. To find a shop or an order, use the search at the top.
                  </div>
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
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate" title={item.label}>{item.label}</p>
                        {item.sublabel && (
                          <p className="text-xs text-foreground/70 truncate" title={item.sublabel}>
                            {item.sublabel}
                          </p>
                        )}
                      </div>
                      {i === selectedIndex && (
                        <ArrowRight className="w-3.5 h-3.5 text-foreground/70 shrink-0" />
                      )}
                    </button>
                  ))
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--card-border)] bg-foreground/[0.02]">
                <div className="flex items-center gap-2 text-xs text-foreground/70">
                  <span>Navigate</span>
                  <kbd className="bg-foreground/5 px-1 py-0.5 rounded font-mono">↑↓</kbd>
                  <span>Select</span>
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
