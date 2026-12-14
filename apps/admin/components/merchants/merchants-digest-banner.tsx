"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  Clock,
  Ban,
  Wallet,
  X,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { useAdminStore } from "@/store/use-admin-store";
import { useMerchantsStats } from "@/hooks/use-merchants-stats";
import { merchantsDigest, type DigestReason } from "@/lib/merchants-digest";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";

const CARD_LOOK: Record<DigestReason, { icon: typeof AlertCircle; accent: string }> = {
  trials_expired: { icon: AlertCircle, accent: "from-rose-500 to-red-600 text-white shadow-rose-500/40" },
  trials_today: { icon: Clock, accent: "from-amber-400 to-orange-500 text-white shadow-amber-500/40" },
  suspended: { icon: Ban, accent: "from-rose-500 to-red-600 text-white shadow-rose-500/40" },
  low_wallet: { icon: Wallet, accent: "from-fuchsia-500 to-pink-600 text-white shadow-fuchsia-500/40" },
};

/** "1 merchant needs your attention", in the page's language. */
function needsYou(shops: number, lang: ConsoleLang): string {
  if (lang === "ar") {
    if (shops === 1) return "متجر واحد يحتاج انتباهك";
    if (shops === 2) return "متجرين يحتاجون انتباهك";
    return `${shops} ${shops <= 10 ? "متاجر" : "متجر"} يحتاجون انتباهك`;
  }
  return `${shops === 1 ? "1 merchant needs" : `${shops} merchants need`} your attention`;
}

/** The Daily Digest cards. Hidden until the Tools group's digest button opens them; the X closes them again. */
export function MerchantsDigestBanner() {
  const setStatusFilter = useAdminStore((s) => s.setStatusFilter);
  const open = useAdminStore((s) => s.digestOpen);
  const setOpen = useAdminStore((s) => s.setDigestOpen);
  // The same read as the status pills, whatever status is picked: the headline
  // is the "Needs attention" pill's number, and a tap on one card leaves the others.
  const { data } = useMerchantsStats({ ignoreStatusFilter: true });
  const lang = useConsoleLang();
  const t = useT();

  const digest = data ? merchantsDigest(data.buckets, lang) : null;

  if (!digest || digest.shops === 0 || !open) return null;
  const headline = needsYou(digest.shops, lang);

  return (
    <AnimatePresence>
      <motion.div
        key="digest"
        initial={{ opacity: 0, y: -8, height: 0 }}
        animate={{ opacity: 1, y: 0, height: "auto" }}
        exit={{ opacity: 0, y: -8, height: 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 32 }}
        className="relative overflow-hidden rounded-3xl border border-foreground/[0.06] bg-gradient-to-br from-rose-50/80 via-amber-50/60 to-orange-50/80 dark:from-rose-400/10 dark:via-amber-400/5 dark:to-orange-400/10 p-4 mb-3"
      >
        <div
          aria-hidden
          className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-rose-300/40 blur-3xl pointer-events-none"
        />

        <div className="relative flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-md shadow-rose-500/30 ring-1 ring-white/20 shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black text-foreground/70">
                {t("Daily Digest", "ملخص اليوم")}
              </p>
              <p className="text-sm font-black text-foreground truncate" title={headline}>
                {headline}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="shrink-0 p-1.5 rounded-full text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
            title={t("Hide the digest", "خفّي الملخص")}
            aria-label={t("Hide the digest", "خفّي الملخص")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex items-center gap-2 flex-wrap">
          {digest.cards.map((card) => {
            const { icon: Icon, accent } = CARD_LOOK[card.reason];
            return (
              <button
                key={card.reason}
                type="button"
                onClick={() => setStatusFilter(card.status)}
                className={cn(
                  "group inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full ring-1 ring-white/20 shadow-sm transition-all hover:scale-105 active:scale-95",
                  "bg-gradient-to-br",
                  accent
                )}
              >
                <span className="w-7 h-7 rounded-full flex items-center justify-center bg-white/15">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="text-base font-black tabular-nums leading-none">
                  {card.count}
                </span>
                <span className="text-xs font-bold opacity-90">
                  {card.label}
                </span>
                <ArrowRight className="w-3 h-3 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
              </button>
            );
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

/** The Tools button that opens and closes the Daily Digest, with how many shops it names. */
export function MerchantsDigestToggle() {
  const { data } = useMerchantsStats({ ignoreStatusFilter: true });
  const open = useAdminStore((s) => s.digestOpen);
  const setOpen = useAdminStore((s) => s.setDigestOpen);
  const lang = useConsoleLang();
  const t = useT();
  const shops = data ? merchantsDigest(data.buckets, lang).shops : 0;
  const label = open
    ? t("Hide the daily digest", "خفّي ملخص اليوم")
    : shops > 0
      ? `${t("Daily digest", "ملخص اليوم")}: ${needsYou(shops, lang)}`
      : t("Daily digest: nothing needs you", "ملخص اليوم: ماكو شي يحتاجك");
  return (
    <ToolbarIconButton
      icon={Sparkles}
      label={label}
      tone={open ? "on" : "plain"}
      pressed={open}
      badge={open ? undefined : shops}
      disabled={shops === 0}
      onClick={() => setOpen(!open)}
    />
  );
}
