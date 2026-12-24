"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import { m, AnimatePresence } from "framer-motion";
import { Bell, Check, Wallet, Building2, Clock, AlertTriangle } from "lucide-react";
import { EASE_CHROME } from "@/lib/animation-constants";
import { TopupRequestsSection, useTopupRequests } from "./topup-requests-section";
import { WhatsAppCustomAlert, WhatsAppHealthAlert, WhatsAppPausedAlert, useWhatsAppHealth } from "./whatsapp-health-alert";
import { BillingCheckAlert, billingCheckCount, useBillingCheck } from "./billing-check-alert";
import { HourlyJobsAlert, hourlyJobsCount, useHourlyJobs } from "./hourly-jobs-alert";
import { PrimeLinkRequestsSection, usePrimeLinkRequests } from "./prime-link-requests-section";
import { formatWhen } from "@/lib/format";
import { staffActionText } from "@/lib/staff-actions";
import { wordList } from "@/lib/word-list";
import { activityKind } from "@/lib/activity-kinds";
import { useRecentSteps, type RecentStep } from "@/hooks/use-recent-steps";
import { isNewStep, useBellReadMark } from "@/hooks/use-bell-read-mark";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { EmptyState, SkeletonRows } from "@/components/shared/kit";
import { StaleLine } from "@/components/shared/stale-line";
import { LoadFailedLine } from "@/components/shared/load-failed-line";

// Icon and tint per kind of step (lib/activity-kinds), keyed on the names the
// console writes; the words come from staffActionText, as on the Team page.
const FREE_TIME = new Set(["extend_trial", "extend_subscription", "convert_trial"]);
const STOPPED = new Set(["suspended", "cancelled", "limited"]);

function getActionConfig(action: string, details: Record<string, unknown> | null): { icon: React.ReactNode; color: string } {
  if (action === "status_change") {
    if (typeof details?.status === "string" && STOPPED.has(details.status)) {
      return { icon: <AlertTriangle className="w-3.5 h-3.5" />, color: "text-[var(--ink-red)]" };
    }
    if (details?.status === "active") return { icon: <Check className="w-3.5 h-3.5" />, color: "text-[var(--ink-green)]" };
  }
  if (FREE_TIME.has(action)) return { icon: <Clock className="w-3.5 h-3.5" />, color: "text-[var(--ink-amber)]" };
  switch (activityKind(action)) {
    case "money":
      return { icon: <Wallet className="w-3.5 h-3.5" />, color: "text-[var(--ink-green)]" };
    case "shop":
      return { icon: <Building2 className="w-3.5 h-3.5" />, color: "text-[var(--ink-blue)]" };
    case "notes":
      return { icon: <Building2 className="w-3.5 h-3.5" />, color: "text-foreground/70" };
    default:
      return { icon: <Bell className="w-3.5 h-3.5" />, color: "text-foreground/70" };
  }
}

const NO_NOTIFICATIONS: RecentStep[] = [];

interface AlarmRead {
  name: string;
  read: { isError: boolean; isFetching: boolean; refetch: () => Promise<unknown> };
}

/**
 * The bell's own checks whose read failed. A failed read used to draw no
 * alarm at all, so "the billing job missed shops" went quiet exactly when
 * reads were failing.
 */
export function uncheckedAlarms(alarms: AlarmRead[]) {
  const failed = alarms.filter((a) => a.read.isError);
  return {
    names: failed.map((a) => a.name),
    retrying: failed.some((a) => a.read.isFetching),
    retry: () => failed.forEach((a) => void a.read.refetch()),
  };
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  // "Mark all read" is kept per staff member in this browser, so a reload does not count the same steps again.
  const { readUpTo, markReadUpTo } = useBellReadMark(useAdminAuth().user?.id ?? null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The bell reads the newest steps itself, so it is right on every page.
  const recent = useRecentSteps();
  const notifications = recent.data ?? NO_NOTIFICATIONS;
  const primeRequests = usePrimeLinkRequests();
  const openPrime = primeRequests.data ?? [];
  const topupRead = useTopupRequests();
  const openTopups = topupRead.data ?? [];
  const whatsappRead = useWhatsAppHealth();
  const whatsapp = whatsappRead.data;
  const interaktEmpty = whatsapp?.interaktEmpty === true;
  const pausedShops = whatsapp?.pausedShops ?? 0;
  const customToSubmit = whatsapp?.customToSubmit ?? 0;
  const billingRead = useBillingCheck();
  const billingCheck = billingRead.data;
  const billingMissed = billingCheckCount(billingCheck) > 0;
  const hourlyRead = useHourlyJobs();
  const hourlyCheck = hourlyRead.data;
  const hourlyMissed = hourlyJobsCount(hourlyCheck) > 0;
  // An alarm whose read failed is not quiet: the bell names it, and counts it once.
  const unchecked = uncheckedAlarms([
    { name: "the receipts", read: topupRead },
    { name: "the Prime link requests", read: primeRequests },
    { name: "WhatsApp", read: whatsappRead },
    { name: "the billing job", read: billingRead },
    { name: "the hourly jobs", read: hourlyRead },
  ]);
  // The alert rows above the list, one list for the count and for the empty
  // line: the hourly row once showed above "No notifications yet".
  const alertRows = [interaktEmpty, pausedShops > 0, customToSubmit > 0, billingMissed, hourlyMissed, unchecked.names.length > 0].filter(Boolean).length;
  // Open Prime and top-up requests always count: they wait on the team, not on a read mark.
  const unreadCount = notifications.filter((n) => isNewStep(n.created_at, readUpTo)).length + openPrime.length + openTopups.length + alertRows;
  const nothingToShow = notifications.length === 0 && openPrime.length === 0 && openTopups.length === 0 && alertRows === 0;

  const markAllRead = useCallback(() => {
    // The list is newest first.
    if (notifications.length > 0) markReadUpTo(notifications[0].created_at);
  }, [notifications, markReadUpTo]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isOpen]);

  return (
    <div className="relative" ref={panelRef}>
      {/* Bell Button: an icon, so it says what it is and how many wait */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} new` : "Notifications"}
        aria-expanded={isOpen}
        className="relative p-2 rounded-xl text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
      >
        <Bell className="w-4.5 h-4.5" aria-hidden />
        {unreadCount > 0 && (
          <m.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold tabular-nums text-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </m.span>
        )}
      </button>

      {/* Dropdown Panel */}
      <AnimatePresence>
        {isOpen && (
          <m.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.2, ease: EASE_CHROME }}
            className="absolute right-0 top-full mt-2 flex max-h-[calc(100vh-88px)] w-[380px] max-w-[calc(100vw-2rem)] flex-col bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between px-4 py-3 border-b border-[var(--card-border)]">
              <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
              {unreadCount > 0 && (
                <button
                  onClick={markAllRead}
                  className="text-xs text-foreground/70 hover:text-foreground transition-colors"
                >
                  Mark all read
                </button>
              )}
            </div>

            {/* One scroll for everything that waits and the steps under it */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {/* A check whose read failed: its alarm cannot show, so say so */}
            {unchecked.names.length > 0 && (
              <div role="alert" className="flex items-start gap-3 border-b border-[var(--card-border)] bg-red-500/5 px-4 py-3">
                <span className="mt-0.5 text-[var(--ink-red)]"><AlertTriangle className="w-3.5 h-3.5" /></span>
                <div className="min-w-0 text-xs">
                  <p className="font-medium text-foreground">Could not check {wordList(unchecked.names)}.</p>
                  <button
                    type="button"
                    onClick={unchecked.retry}
                    disabled={unchecked.retrying}
                    className="mt-1 font-semibold text-foreground underline underline-offset-2 disabled:text-foreground/60"
                  >
                    {unchecked.retrying ? "Loading" : "Try again"}
                  </button>
                </div>
              </div>
            )}

            {/* The daily renewal job missed shops: a trial or a month it did not reach */}
            {billingMissed && billingCheck && <BillingCheckAlert check={billingCheck} onOpen={() => setIsOpen(false)} />}

            {/* An hourly job failed or stopped, or a pause did not lift on its own */}
            {hourlyMissed && hourlyCheck && <HourlyJobsAlert check={hourlyCheck} />}

            {/* Interakt wallet empty: every shop's WhatsApp is stopped */}
            {interaktEmpty && <WhatsAppHealthAlert since={whatsapp?.since ?? null} />}

            {/* Shops whose automatic WhatsApp is paused to protect the shared number */}
            {pausedShops > 0 && <WhatsAppPausedAlert count={pausedShops} onOpen={() => setIsOpen(false)} />}

            {/* Shops' paid custom WhatsApp messages waiting for us to submit them */}
            {customToSubmit > 0 && <WhatsAppCustomAlert count={customToSubmit} onOpen={() => setIsOpen(false)} />}

            {/* Top-up receipts: shops waiting for our team to add their money */}
            <TopupRequestsSection requests={openTopups} />

            {/* Prime link requests: shops whose link waits on Prime or on us */}
            <PrimeLinkRequestsSection requests={openPrime} />

            {/* Notifications list */}
            <div>
              <StaleLine read={recent} what="the recent steps" kept="list" className="px-4 pt-3" />
              {recent.isError && !recent.data ? (
                <LoadFailedLine
                  className="justify-center px-4 py-6"
                  what="the recent steps"
                  error={recent.error}
                  onRetry={() => void recent.refetch()}
                  retrying={recent.isFetching}
                />
              ) : recent.isPending ? (
                // Pending, not loading: the read may still wait for the page's own reads.
                <div className="p-4">
                  <p className="sr-only">Loading...</p>
                  <SkeletonRows count={4} row="h-10" />
                </div>
              ) : nothingToShow ? (
                <EmptyState icon={Check} title="Nothing waits for you" />
              ) : (
                notifications.map((notif) => {
                  const config = getActionConfig(notif.action, notif.details);
                  const isRead = !isNewStep(notif.created_at, readUpTo);

                  const row = (
                    <>
                      <span className={`mt-0.5 ${config.color}`}>{config.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground">
                          {notif.actor && <span className="font-semibold">{notif.actor} · </span>}
                          {staffActionText(notif.action, notif.details)}
                        </p>
                        {/* The shop by name: the raw detail values read as ids and "[object Object]". */}
                        {notif.business_name && (
                          <p className="text-xs text-foreground/70 truncate name-dir mt-0.5" title={notif.business_name}>{notif.business_name}</p>
                        )}
                        <p className="text-xs text-foreground/70 mt-0.5">{formatWhen(notif.created_at)}</p>
                      </div>
                      {!isRead && <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" aria-label="New" role="img" />}
                    </>
                  );
                  const rowClass = `flex items-start gap-3 px-4 py-3 border-b border-[var(--card-border)] last:border-0 ${isRead ? "" : "bg-foreground/[0.02]"}`;

                  // A deleted shop has no name and no page to open.
                  return notif.tenant_id && notif.business_name ? (
                    <Link
                      key={notif.id}
                      href={`/merchants/${notif.tenant_id}`}
                      onClick={() => setIsOpen(false)}
                      className={`${rowClass} transition-colors hover:bg-foreground/[0.05]`}
                    >
                      {row}
                    </Link>
                  ) : (
                    <div key={notif.id} className={rowClass}>
                      {row}
                    </div>
                  );
                })
              )}
            </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
