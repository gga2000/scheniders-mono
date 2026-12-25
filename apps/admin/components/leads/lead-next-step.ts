import type { Lead, LeadActivity, LeadActivityType, LeadFollowUp, LeadSourcePlatform } from "@/types/leads";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { formatDay, formatTime } from "@/lib/format";

/*
 * What the top of the lead page reads: the next step, the last touches and
 * the lead's own page.
 */

/** The open follow-up that comes first; the oldest overdue one before any still to come. */
export function nextFollowUp(followUps: readonly LeadFollowUp[]): { next: LeadFollowUp | null; more: number } {
  const open = followUps
    .filter((step) => !step.is_completed)
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  return { next: open[0] ?? null, more: Math.max(0, open.length - 1) };
}

/** "Today", "Tomorrow", "Yesterday", else "Sun 27 Dec", on the Baghdad calendar. */
export function dayWords(instant: string | Date, now: Date): string {
  const day = dayOf(instant);
  const today = dayOf(now);
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return formatDay(instant, now);
}

/** "Tomorrow, 11:00". */
export function dayTimeWords(instant: string | Date, now: Date): string {
  return `${dayWords(instant, now)}, ${formatTime(instant)}`;
}

/** Morning calls go out at 10:00, as the shop window's call back does. */
const STEP_TIME = "T10:00";

function isFriday(day: string): boolean {
  return new Date(`${day}T00:00:00Z`).getUTCDay() === 5;
}

/**
 * The days offered for a next step, each at 10:00 in Baghdad: tomorrow, in
 * three days and in a week. A Friday moves to the Saturday after it: shops
 * rest on Friday. As a date-and-time box holds them ('2026-12-26T10:00').
 */
export function nextStepPicks(now: Date): string[] {
  const today = dayOf(now);
  const days = [1, 3, 7].map((ahead) => {
    const day = addDays(today, ahead);
    return isFriday(day) ? addDays(day, 1) : day;
  });
  return [...new Set(days)].map((day) => `${day}${STEP_TIME}`);
}

/** What counts as a touch: someone wrote, rang or moved the lead. The score and tags change by themselves. */
const TOUCHES: ReadonlySet<LeadActivityType> = new Set([
  "note",
  "call",
  "whatsapp",
  "email",
  "meeting",
  "status_change",
  "store_created",
  "follow_up",
  "conversion",
]);

export function lastTouches(activities: readonly LeadActivity[], count = 3): LeadActivity[] {
  return activities
    .filter((activity) => TOUCHES.has(activity.activity_type))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, count);
}

const PROFILE: Partial<Record<LeadSourcePlatform, string>> = {
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  tiktok: "https://www.tiktok.com/@",
  snapchat: "https://www.snapchat.com/add/",
  youtube: "https://www.youtube.com/@",
  twitter: "https://x.com/",
};

/**
 * The lead's own page: the link on file, or the platform's page for its
 * handle. Links are typed by hand and imported, so only a web address is
 * ever opened.
 */
export function leadPageLink(lead: Pick<Lead, "platform" | "platform_url" | "handle">): string | null {
  const typed = lead.platform_url?.trim();
  if (typed) {
    const address = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
    const url = URL.canParse(address) ? new URL(address) : null;
    if (url && (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".")) return url.href;
  }
  const handle = lead.handle?.trim().replace(/^@/, "");
  const base = PROFILE[lead.platform];
  return handle && base ? `${base}${encodeURIComponent(handle)}` : null;
}
