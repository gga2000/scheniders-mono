"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Bell } from "lucide-react";
import { Segmented } from "@/components/shared/kit";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { isNewStep, useBellReadMark } from "@/hooks/use-bell-read-mark";
import { useRecentSteps } from "@/hooks/use-recent-steps";
import { EASE_CHROME } from "@/lib/animation-constants";
import { useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";
import { HappenedTab } from "./happened-tab";
import { useBellWaiting } from "./use-bell-waiting";
import { WaitingTab } from "./waiting-tab";

const capped = (count: number) => (count > 99 ? "99+" : String(count));

/**
 * The bell in two tabs (design board d6): what waits for this login, and what
 * happened. The red number counts only what waits. Both used to be one list,
 * so the number was always high and meant nothing. A check whose read failed
 * is a "?" on the bell, or a "+" beside the number it could still count, and
 * has its own row inside: never a quiet zero.
 */
export function NotificationBell() {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<"waiting" | "happened">("waiting");
  const panelRef = useRef<HTMLDivElement>(null);
  const waiting = useBellWaiting();
  // "Mark all read" is kept per staff member in this browser, so a reload does not count the same steps again.
  const { readUpTo, markReadUpTo } = useBellReadMark(useAdminAuth().user?.id ?? null);
  // The bell reads the newest steps itself, so it is right on every page.
  const recent = useRecentSteps();
  const newest = recent.data?.[0];
  // The list is newest first.
  const hasNew = newest !== undefined && isNewStep(newest.created_at, readUpTo);
  const unknown = waiting.failures.some((failure) => failure.mine);
  const { count } = waiting;
  const badge = count > 0 ? `${capped(count)}${unknown && count <= 99 ? "+" : ""}` : unknown ? "?" : null;

  const leave = useCallback(() => setIsOpen(false), []);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) leave();
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isOpen, leave]);

  // It always opens on what waits, also when the last look ended on the other tab.
  const toggle = () => {
    if (!isOpen) {
      setTab("waiting");
      waiting.freshen();
    }
    setIsOpen(!isOpen);
  };

  const label = [
    t("Notifications", "التنبيهات"),
    ...(count > 0 ? [t(`${count} waiting on you`, `${count} تنتظرك`)] : []),
    ...(unknown ? [t("some checks failed", "اكو فحوصات ما جاوبت")] : []),
  ].join(t(", ", "، "));

  return (
    <div className="relative" ref={panelRef}>
      {/* The bell: an icon, so it says what it is and how many wait. */}
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-expanded={isOpen}
        className="relative p-2 rounded-xl text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
      >
        <Bell className="w-4.5 h-4.5" aria-hidden />
        {badge && (
          <m.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className={cn(
              "absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums text-white",
              count > 0 ? "bg-red-600" : "bg-zinc-600",
            )}
          >
            {badge}
          </m.span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <m.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.2, ease: EASE_CHROME }}
            className="absolute right-0 top-full mt-2 flex max-h-[calc(100vh-88px)] w-[420px] max-w-[calc(100vw-2rem)] flex-col bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--card-border)] px-3 py-2.5">
              <Segmented
                label={t("Notifications", "التنبيهات")}
                value={tab}
                onChange={setTab}
                options={[
                  {
                    value: "waiting",
                    label: (
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        {t("Waiting on you", "ينتظرك")}
                        {badge && <span className="tabular-nums">{badge}</span>}
                      </span>
                    ),
                  },
                  {
                    value: "happened",
                    label: (
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        {t("What happened", "شنو صار")}
                        {hasNew && <span className="h-2 w-2 rounded-full bg-blue-500" role="img" aria-label={t("New", "جديد")} />}
                      </span>
                    ),
                  },
                ]}
              />
              {tab === "happened" && hasNew && (
                <button
                  type="button"
                  onClick={() => markReadUpTo(newest.created_at)}
                  className="shrink-0 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  {t("Mark all read", "كلها مقروءة")}
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {tab === "waiting" ? (
                <WaitingTab waiting={waiting} onLeave={leave} />
              ) : (
                <HappenedTab recent={recent} readUpTo={readUpTo} waiting={waiting} onLeave={leave} />
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
