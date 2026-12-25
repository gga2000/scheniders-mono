"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { LastActor } from "@/hooks/use-last-actors";
import { formatWhen } from "@/lib/format";
import { useConsoleLang } from "@/lib/console-lang";
import { whoWords } from "@/lib/shop-timeline";
import { staffActionText } from "@/lib/staff-actions";
import { staffStepTextAr } from "@/lib/staff-step-words-ar";

const ACTION_LABELS: Record<string, string> = {
  topup: "topped up",
  top_up_wallet: "topped up",
  status_change: "changed status",
  plan_change: "changed plan",
  pause_tenant: "paused",
  unpause_tenant: "resumed",
  suspend_tenant: "suspended",
  reactivate_tenant: "reactivated",
  extend_trial: "extended trial",
  extend_subscription: "extended subscription",
  add_note: "added a note",
  mention_in_note: "was mentioned",
  impersonate: "impersonated",
  auto_renew_toggle: "toggled auto-renew",
  bulk_action: "ran bulk action",
};

/** The same verbs in Arabic: "شحن"، "غيّر الحالة". */
const ACTION_LABELS_AR: Record<string, string> = {
  topup: "شحن المحفظة",
  top_up_wallet: "شحن المحفظة",
  status_change: "غيّر الحالة",
  plan_change: "غيّر الباقة",
  pause_tenant: "وقّفه مؤقتاً",
  unpause_tenant: "رجّع شغّله",
  suspend_tenant: "وقّفه",
  reactivate_tenant: "رجّع فعّله",
  extend_trial: "مدّد التجربة",
  extend_subscription: "مدّد الاشتراك",
  add_note: "ضاف ملاحظة",
  mention_in_note: "انذكر بملاحظة",
  impersonate: "دخل بحساب المتجر",
  auto_renew_toggle: "غيّر التجديد التلقائي",
  bulk_action: "سوّى إجراء جماعي",
};

interface LastActorBadgeProps {
  actor: LastActor | null | undefined;
  size?: "xs" | "sm";
  showLabel?: boolean;
}

export function LastActorBadge({ actor, size = "xs", showLabel = false }: LastActorBadgeProps) {
  const [open, setOpen] = useState(false);
  const lang = useConsoleLang();

  if (!actor) return null;

  const dimensions = size === "xs" ? "w-5 h-5" : "w-6 h-6";
  const text = size === "xs" ? "text-xs" : "text-xs";
  const name = whoWords(actor.display_name, lang);
  const initials = name.charAt(0).toUpperCase();
  // A step with no verb of its own here reads as it does in the bell and on the Team page.
  const verb =
    (lang === "ar" ? ACTION_LABELS_AR : ACTION_LABELS)[actor.action] ??
    (lang === "ar" ? staffStepTextAr(actor.action, null) : staffActionText(actor.action, null));

  return (
    <div
      className="relative inline-flex items-center gap-1 group/lastactor"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {actor.avatar_url ? (
        <ThumbImg
          size={24}
          src={actor.avatar_url}
          alt=""
          className={cn(
            dimensions,
            "rounded-full object-cover ring-2 ring-[var(--card-bg)] shrink-0"
          )}
        />
      ) : (
        <div
          className={cn(
            dimensions,
            text,
            "rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 ring-2 ring-[var(--card-bg)] flex items-center justify-center text-white font-black shrink-0"
          )}
        >
          {initials}
        </div>
      )}
      {showLabel && (
        <span className="text-xs font-semibold text-foreground/70 name-dir truncate max-w-[80px]" title={name}>
          {name}
        </span>
      )}

      {open && (
        <div className="absolute top-full left-0 mt-1.5 z-50 w-48 p-2.5 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="flex items-center gap-2">
            {actor.avatar_url ? (
              <ThumbImg
                size={28}
                src={actor.avatar_url}
                alt=""
                className="w-7 h-7 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center text-white text-xs font-black shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground name-dir truncate leading-tight" title={name}>
                {name}
              </p>
              {/* A staff row with no name is named by its email (round 24 UX new 4): say it once. */}
              {actor.email && actor.email !== actor.display_name && (
                <p className="text-xs text-foreground/70 truncate leading-tight" title={actor.email}>
                  {actor.email}
                </p>
              )}
            </div>
          </div>
          <p className="text-xs text-foreground/70 mt-1.5 leading-snug">
            <span className="font-semibold text-foreground/80">{verb}</span>
            <span className="text-foreground/70"> · {formatWhen(actor.when, new Date(), lang)}</span>
          </p>
        </div>
      )}
    </div>
  );
}
