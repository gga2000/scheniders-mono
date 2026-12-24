"use client";

import { BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useSupportPush } from "@/hooks/use-support-push";
import { useT } from "@/lib/console-lang";

/**
 * Shown on a person's own My work while none of their devices rings (round 1,
 * 24 Dec 2026): chats, due calls and the 9 AM list go to one person now, so a
 * person without alerts misses them.
 */
export function AlertsReminder() {
  const t = useT();
  const { state, busy, turnOn } = useSupportPush();
  if (state === "checking" || state === "on") return null;
  const why = {
    off: t("Your chats, your calls and your 9 AM list ring this device once you turn them on.", "محادثاتك واتصالاتك وقائمة الساعة 9 ترن على هذا الجهاز من تشغلها."),
    blocked: t("This browser blocks them. Allow notifications for this site in the browser settings.", "المتصفح سادها. اسمح بالتنبيهات لهذا الموقع من إعدادات المتصفح."),
    unsupported: t("This browser cannot get alerts. On iPhone, add this page to the Home Screen first.", "هذا المتصفح ما يستلم تنبيهات. بالآيفون، ضيف هاي الصفحة للشاشة الرئيسية أول."),
  }[state];
  return (
    <section aria-label={t("Alerts are off", "التنبيهات مطفية")} className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-100 px-4 py-3 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
      <BellOff className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 basis-[240px] text-[14px]">
        <span className="font-semibold">{t("Your alerts are off.", "تنبيهاتك مطفية.")}</span> {why}
      </p>
      {state === "off" && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            turnOn().then(undefined, (error: unknown) => toast.error(error instanceof Error ? error.message : t("Could not turn alerts on.", "ما كدرنا نشغل التنبيهات.")))
          }
          className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#1E1E1E] px-4 text-[13px] font-semibold text-white hover:bg-[#2D2D2D] disabled:opacity-60 dark:bg-white dark:text-[#1E1E1E]"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t("Turn on alerts", "شغّل التنبيهات")}
        </button>
      )}
    </section>
  );
}
