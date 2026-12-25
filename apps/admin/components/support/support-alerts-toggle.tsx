"use client";

import { Bell, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useSupportPush } from "@/hooks/use-support-push";
import { useT } from "@/lib/console-lang";

const HINT: Record<"unsupported" | "blocked", { en: string; ar: string }> = {
  unsupported: {
    en: "This browser cannot get alerts. On iPhone, add this page to the Home Screen first.",
    ar: "هذا المتصفح ما يستلم تنبيهات. بالآيفون، ضيف هاي الصفحة للشاشة الرئيسية أول.",
  },
  blocked: {
    en: "Notifications are blocked for this site. Allow them in the browser settings.",
    ar: "التنبيهات مسدودة لهذا الموقع. اسمح بيها من إعدادات المتصفح.",
  },
};

/** Turns new-message alerts on or off for this device. */
export function SupportAlertsToggle() {
  const t = useT();
  const { state, busy, turnOn, turnOff } = useSupportPush();

  if (state === "checking") return null;

  if (state === "unsupported" || state === "blocked") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-foreground-muted" title={t(HINT[state].en, HINT[state].ar)}>
        <BellOff className="h-4 w-4" />
        {state === "blocked" ? t("Alerts blocked", "التنبيهات مسدودة") : t("No alerts here", "ماكو تنبيهات هنا")}
      </span>
    );
  }

  const on = state === "on";
  const failed = (error: unknown) => toast.error(error instanceof Error ? error.message : t("Could not change alerts.", "ما كدرنا نغيّر التنبيهات."));
  const run = () =>
    on
      ? turnOff().then(() => toast.success(t("Alerts off on this device.", "التنبيهات انطفت على هذا الجهاز.")), failed)
      : turnOn().then((now) => {
          if (now) toast.success(t("Alerts on. A new message will ping this device.", "التنبيهات شغّالة. أي رسالة جديدة تنبّه هذا الجهاز."));
        }, failed);

  return (
    <button
      type="button"
      onClick={run}
      disabled={busy}
      title={
        on
          ? t("New merchant messages ping this device.", "رسائل التجار الجديدة تنبّه هذا الجهاز.")
          : t("Get a ping on this device when a merchant writes.", "خلّي هذا الجهاز ينبّهك من يكتب تاجر.")
      }
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors disabled:opacity-60",
        on
          ? "border-emerald-600/30 bg-emerald-600/10 text-[var(--ink-green)]"
          : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5",
      )}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : on ? (
        <Bell className="h-4 w-4" />
      ) : (
        <BellOff className="h-4 w-4" />
      )}
      {on ? t("Alerts on", "التنبيهات شغّالة") : t("Turn on alerts", "شغّل التنبيهات")}
    </button>
  );
}
