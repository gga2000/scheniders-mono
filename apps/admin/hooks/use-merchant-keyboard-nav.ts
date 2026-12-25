"use client";

import { useEffect, useCallback } from "react";
import { useAdminStore } from "@/store/use-admin-store";

interface UseMerchantKeyboardNavOptions {
  merchants: Array<{ id: string }>;
  onOpenDetail: (id: string) => void;
  onToggleShortcuts: () => void;
  /**
   * A window is open over the list (a bulk step, compare, filters, the list of
   * shortcuts): the list's keys wait, so Escape or x never changes the picked
   * shops under it (round 21, UX new 8). Escape also never reached the
   * shortcuts window: clearing the picks redrew the page first, and took the
   * window's own key listener away in the middle of the press.
   */
  paused?: boolean;
}

export function useMerchantKeyboardNav({
  merchants,
  onOpenDetail,
  onToggleShortcuts,
  paused = false,
}: UseMerchantKeyboardNavOptions) {
  const {
    focusedIndex,
    setFocusedIndex,
    clearSelection,
    toggleMerchantSelection,
    toggleStar,
  } = useAdminStore();

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (paused) return;
      // Skip when user is typing in an input or textarea
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      // Also skip if the active element is contentEditable
      if ((document.activeElement as HTMLElement)?.isContentEditable) return;

      switch (e.key) {
        // ── Navigation: j / ArrowDown — move focus down ──
        case "j":
        case "ArrowDown": {
          if (merchants.length === 0) break;
          e.preventDefault();
          const next =
            focusedIndex === null
              ? 0
              : Math.min(focusedIndex + 1, merchants.length - 1);
          setFocusedIndex(next);
          break;
        }

        // ── Navigation: k / ArrowUp — move focus up ──
        case "k":
        case "ArrowUp": {
          if (merchants.length === 0) break;
          e.preventDefault();
          const prev =
            focusedIndex === null
              ? 0
              : Math.max(focusedIndex - 1, 0);
          setFocusedIndex(prev);
          break;
        }

        // ── Navigation: Enter — open focused merchant detail ──
        case "Enter": {
          if (focusedIndex !== null && merchants[focusedIndex]) {
            e.preventDefault();
            onOpenDetail(merchants[focusedIndex].id);
          }
          break;
        }

        // ── Navigation: / — focus search input ──
        case "/": {
          e.preventDefault();
          const searchInput = document.querySelector<HTMLElement>(
            "[data-merchant-search]"
          );
          searchInput?.focus();
          break;
        }

        // ── Escape — deselect all ──
        case "Escape": {
          e.preventDefault();
          clearSelection();
          break;
        }

        // ── Selection: x — toggle selection on focused merchant ──
        case "x": {
          if (focusedIndex !== null && merchants[focusedIndex]) {
            e.preventDefault();
            toggleMerchantSelection(merchants[focusedIndex].id);
          }
          break;
        }

        // ── Actions: s — toggle star on focused merchant ──
        case "s": {
          if (focusedIndex !== null && merchants[focusedIndex]) {
            e.preventDefault();
            toggleStar(merchants[focusedIndex].id);
          }
          break;
        }

        // ── Help: ? — show keyboard shortcuts overlay ──
        case "?": {
          e.preventDefault();
          onToggleShortcuts();
          break;
        }

        default:
          break;
      }
    },
    [
      paused,
      focusedIndex,
      merchants,
      setFocusedIndex,
      clearSelection,
      toggleMerchantSelection,
      toggleStar,
      onOpenDetail,
      onToggleShortcuts,
    ]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleKeyDown]);
}
