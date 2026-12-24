"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X, Clock, Download, CreditCard, Wallet, Activity, UserCheck } from "lucide-react";
import { useCan } from "@/hooks/use-admin-auth";
import { tooManyShops } from "@/lib/bulk-not-done";
import type { AdminAction } from "@/types/admin";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface MerchantBulkBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onBulkAction: (action: string) => void;
  /** Whether "Compare" is offered. The Subscriptions view has no compare window, so it turns it off. */
  compare?: boolean;
}

/** Each action with what the server asks of the role (api/bulk, api/export, api/support/owner/bulk). */
const BULK_ACTIONS: { key: string; label: string; labelAr: string; icon: typeof Wallet; needs: AdminAction[]; primary?: boolean }[] = [
  // First, and the one filled pill: the support desk's owner for every ticked shop.
  { key: "assign-owner", label: "Assign owner", labelAr: "عيّن المسؤول", icon: UserCheck, needs: ["bulk_action", "handle_support"], primary: true },
  { key: "top-up", label: "Top up", labelAr: "شحن", icon: Wallet, needs: ["bulk_action", "top_up_wallet"] },
  { key: "extend-trial", label: "Extend trial", labelAr: "مدّد التجربة", icon: Clock, needs: ["bulk_action"] },
  { key: "export", label: "Export", labelAr: "تصدير", icon: Download, needs: ["export_data"] },
  { key: "change-plan", label: "Change plan", labelAr: "غيّر الباقة", icon: CreditCard, needs: ["bulk_action"] },
];

export function MerchantBulkBar({
  selectedCount,
  onClearSelection,
  onBulkAction,
  compare = true,
}: MerchantBulkBarProps) {
  const t = useT();
  const lang = useConsoleLang();
  const can = useCan();
  const actions = BULK_ACTIONS.filter((a) => a.needs.every(can));
  // /api/bulk (every action that needs bulk_action) takes at most 100 shops:
  // say so as soon as more are ticked, not after the form is filled. Export
  // has no such limit.
  const tooMany = tooManyShops(selectedCount, lang);
  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <motion.div
          initial={{ y: 20, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 20, opacity: 0, scale: 0.95 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          // Centred on the page beside the menu (272 px wide, 88 px as icons), not on the window.
          className="fixed bottom-6 left-1/2 md:left-[calc(50%+136px)] md:in-data-[menu=icons]:left-[calc(50%+44px)] -translate-x-1/2 z-50"
        >
          <div className="bg-[#1E1E1E]/95 dark:bg-[#1E1E1E]/95 backdrop-blur-xl text-white rounded-full ring-1 ring-white/10 shadow-2xl shadow-black/40 pl-2 pr-2 py-1.5 flex items-center gap-1.5">
            {/* Selection count chip */}
            <div className="flex items-center gap-2 pl-2 pr-1 py-1">
              <span className="w-6 h-6 rounded-full bg-violet-500 text-white text-xs font-black flex items-center justify-center shadow-sm shadow-violet-500/40">
                {selectedCount}
              </span>
              <span className="text-xs font-semibold whitespace-nowrap text-white/90">
                {t("selected", "محدد")}
              </span>
              <button
                onClick={onClearSelection}
                className="p-1 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition-colors"
                aria-label={t("Clear selection", "شيل التحديد")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Divider */}
            <div className="w-px h-5 bg-white/15" />

            {/* Compare — only when 2-4 selected */}
            {compare && selectedCount >= 2 && selectedCount <= 4 && (
              <>
                <button
                  onClick={() => onBulkAction("compare")}
                  className="px-3 py-1.5 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 hover:from-violet-400 hover:to-fuchsia-400 text-white text-xs font-bold shadow-sm shadow-violet-500/40 ring-1 ring-white/20 transition-all flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Activity className="h-3.5 w-3.5" />
                  {t("Compare", "قارن")}
                </button>
                <div className="w-px h-5 bg-white/15" />
              </>
            )}

            {tooMany && (
              <span role="status" className="px-2 text-xs font-semibold whitespace-nowrap text-amber-300">
                {tooMany}
              </span>
            )}

            {/* Actions */}
            {actions.map(({ key, label, labelAr, icon: Icon, needs, primary }) => (
              <button
                key={key}
                onClick={() => onBulkAction(key)}
                disabled={tooMany !== null && needs.includes("bulk_action")}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                  primary
                    ? "bg-white text-[#1E1E1E] hover:bg-white/90 disabled:hover:bg-white"
                    : "hover:bg-white/10 text-white/90 hover:text-white disabled:hover:bg-transparent"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t(label, labelAr)}
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
