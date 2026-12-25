// supabase/functions/_shared/deliver.ts
//
// How the push senders hand one message to each device. Every device ends as
// one row in notification_deliveries, whatever happens on the way: before
// 24 Dec 2026 one dropped connection to Google ended the run and left no row,
// not even for the phones that did ring.

/** A push service answers in well under a second; past this the device counts as failed. */
export const SEND_LIMIT_MS = 10_000;

export interface Outcome {
    status: "sent" | "failed" | "pruned";
    detail?: string;
}

const reason = (error: unknown): string => (error instanceof Error ? `${error.name}: ${error.message}` : String(error));

/**
 * Sends to all devices side by side, so a slow one holds up no other. A send
 * that throws is a failed device, never a failed run.
 */
export function deliverAll<D>(devices: readonly D[], send: (device: D) => Promise<Outcome>): Promise<{ device: D; outcome: Outcome }[]> {
    return Promise.all(devices.map(async (device) => {
        try {
            return { device, outcome: await send(device) };
        } catch (error) {
            return { device, outcome: { status: "failed" as const, detail: reason(error).slice(0, 300) } };
        }
    }));
}
