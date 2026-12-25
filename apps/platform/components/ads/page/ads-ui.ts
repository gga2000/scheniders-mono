/**
 * Shared looks of the Ads page, copied from the Finances family (dark strip,
 * amber banners, pill tabs) so ads, reports and finances read as one set
 * without moving Finances files (agreed with the reports redesign, 2026-11-29).
 */

/** A white card that follows the theme. */
export const CARD = "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]";

/** The card titles. */
export const CARD_TITLE = "text-left text-[16px] font-semibold tracking-[-0.01em] text-foreground";

/** An amber attention line with an underlined action at its end. */
export const BANNER =
    "flex w-full items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-amber-900 transition-colors hover:bg-amber-500/15 dark:text-amber-100";

/** A quiet bordered button, as on the Finances header. */
export const BUTTON =
    "inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400 disabled:opacity-50";

/** The dark filled button for the one main action of a card or step. */
export const BUTTON_DARK =
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-stone-900 px-4 py-2.5 text-[13.5px] font-semibold text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-primary dark:text-primary-foreground dark:hover:bg-[var(--button-primary-hover)]";

/** Small rounded status pills. */
export const PILL = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold";
export const PILL_GOOD = "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
export const PILL_BAD = "bg-rose-500/12 text-rose-700 dark:text-rose-300";
export const PILL_WATCH = "bg-amber-500/15 text-amber-800 dark:text-amber-200";
export const PILL_QUIET = "bg-stone-500/10 text-stone-600 dark:text-stone-300";
export const PILL_ADS = "bg-[#4f63d8]/12 text-[#3a4cc0] dark:text-[#a9b4ff]";

/** Meta's colour for ad spend across the app (Finances ads line). */
export const SPEND_COLOR = "#4f63d8";

/** Ads Manager, opened on the shop's own ad account. */
export function adsManagerUrl(adAccountId: string): string {
    return `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${encodeURIComponent(adAccountId)}`;
}

/** Ads Manager with these ads already ticked. */
export function adsManagerAdsUrl(adAccountId: string, adIds: ReadonlyArray<string>): string {
    const query = new URLSearchParams({ act: adAccountId, selected_ad_ids: adIds.join(",") });
    return `https://adsmanager.facebook.com/adsmanager/manage/ads?${query.toString()}`;
}

/** Where a business makes a system-user token. */
export const META_SYSTEM_USERS_URL = "https://business.facebook.com/settings/system-users";

/** Where a business shares an ad account with a partner («Assign partners»). */
export const META_AD_ACCOUNTS_URL = "https://business.facebook.com/settings/ad-accounts";

/** A thin bar in the profit green. */
export const PROFIT_BAR = "bg-[#13a06a]";
