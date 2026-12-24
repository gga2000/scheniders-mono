import { z } from "zod";
import { reportOrderSchema } from "@/lib/analytics/report-order-facts";

/**
 * The first-load read of the Reports page. On /reports the head script
 * (lib/boot/script.ts) asks /api/boot/report for the orders the page opens on
 * while the page's code downloads. It is a request of its own, so its few
 * thousand rows never hold up the session answer (/api/boot).
 */
export const BootReportSchema = z.object({
    v: z.literal(1),
    userId: z.string(),
    tenantId: z.string(),
    /** The instants the rows were read between (reportOrdersSpan). */
    from: z.string(),
    to: z.string(),
    rows: reportOrderSchema.array(),
});
export type BootReport = z.infer<typeof BootReportSchema>;

/** The global the head script leaves the pending rows on. */
export const BOOT_REPORT_GLOBAL = "__fermiBootReport";
