import type { ReportOrder } from "@/lib/analytics/report-order-facts";
import { BOOT_REPORT_GLOBAL, BootReportSchema } from "@/lib/boot/report";
import type { BootFetchResult } from "@/lib/boot/schema";
import { reportError } from "@/lib/report-error";

declare global {
    interface Window {
        [BOOT_REPORT_GLOBAL]?: Promise<BootFetchResult>;
    }
}

/** An answer older than this is not used: the report is opened long after the page load that asked for it. */
export const BOOT_REPORT_MAX_AGE_MS = 60_000;

/**
 * This page load's first report orders (lib/boot/report.ts), taken once, when
 * they are the ones `want` names. Null when none were asked for or sent, or
 * they are for another user, shop or period: the page then reads its own.
 */
export async function takeBootReport(want: { userId: string; tenantId: string; from: string; to: string }): Promise<ReportOrder[] | null> {
    if (typeof window === "undefined") return null;
    const pending = window[BOOT_REPORT_GLOBAL];
    delete window[BOOT_REPORT_GLOBAL];
    if (!pending) return null;
    const result = await pending;
    if (result.status !== 200 || Date.now() - result.at > BOOT_REPORT_MAX_AGE_MS) return null;
    const parsed = BootReportSchema.safeParse(result.body);
    if (!parsed.success) {
        // The server and this code disagree on the answer's shape: a bug to fix, so it is reported.
        reportError(new Error("first-load report orders have an unexpected shape"), {
            tags: { area: "boot", kind: "contract" },
            extra: { issues: parsed.error.issues.slice(0, 10) },
        });
        return null;
    }
    const { userId, tenantId, from, to, rows } = parsed.data;
    const wanted = userId === want.userId && tenantId === want.tenantId && from === want.from && to === want.to;
    return wanted ? rows : null;
}
