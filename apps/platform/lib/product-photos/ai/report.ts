import * as Sentry from "@sentry/nextjs";
import { clearFailure, reportFailureOnce } from "@/lib/prime/report-on-change";

/** The steps that run after the phone got its answer, when nobody hears an error. */
type Step = "make" | "write-down" | "tell" | "delete";
const keyOf = (step: Step) => `product-photo-${step}`;

/**
 * Reports a failed step. The server's log has every one; Sentry gets the same
 * failure once: a dead AI key must not spend a report on every photo. Sent
 * before the function freezes, or it is lost.
 */
export async function reportStep(step: Step, error: unknown, extra: Record<string, unknown>): Promise<void> {
    console.warn(`[product-photos] ${step} failed:`, error, extra);
    reportFailureOnce(keyOf(step), error, extra);
    await Sentry.flush(2000);
}

/** The step works: its next failure is news again. */
export function stepWorked(step: Step): void {
    clearFailure(keyOf(step));
}
