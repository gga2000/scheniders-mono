"use client";

import { useLanguage } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { PauseCircle } from "lucide-react";

const BLOCK_KEYS = new Set(["new_orders", "new_products", "team_invites", "storefront_writes"]);

type Translate = (key: string, vars?: Record<string, string | number>) => string;

function formatRemaining(pausedUntil: string | null | undefined, t: Translate): string {
    if (!pausedUntil) return t("paused.until.notice");
    const hours = (Date.parse(pausedUntil) - Date.now()) / 3_600_000;
    if (Number.isNaN(hours) || hours < 1) return t("paused.until.soon");
    return hours >= 24
        ? t("paused.until.days", { count: Math.round(hours / 24) })
        : t("paused.until.hours", { count: Math.round(hours) });
}

/**
 * Informational banner shown when an admin has paused this merchant.
 * Renders only when status === 'limited' and the pause window hasn't lapsed.
 *
 * Doesn't block the UI — paused merchants can still navigate; the server-side
 * guards in `lib/restrictions.ts` are what actually refuse blocked writes.
 */
export function TenantPausedBanner() {
    const { t, language } = useLanguage();
    const { data } = useTenant();

    if (!data || data.status !== "limited") return null;

    const r = data.restrictions;
    if (!r) return null;

    // Expired pause — DB will be auto-cleared on the next server-side check.
    if (r.paused_until && Date.parse(r.paused_until) <= Date.now()) {
        return null;
    }

    const blocked = Object.entries(r.blocks ?? {})
        .filter(([k, on]) => on && BLOCK_KEYS.has(k))
        .map(([k]) => t(`paused.list.${k}`));
    const what = blocked.length ? blocked.join(language === "ar" ? "، " : ", ") : t("paused.list.some");

    return (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 flex items-center gap-3 text-sm">
            <PauseCircle className="w-4 h-4 shrink-0" />
            <div dir="auto" className="min-w-0 flex-1 text-left">
                <span className="font-medium">{t("paused.title")}</span>{" "}
                <span>
                    {t("paused.line", { what, until: formatRemaining(r.paused_until, t) })}
                </span>
                {r.reason ? (
                    <span className="text-amber-800/80"> — {r.reason}</span>
                ) : null}
            </div>
        </div>
    );
}
