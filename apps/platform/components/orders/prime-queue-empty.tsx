"use client";

import { QueueDone } from "@/components/orders/queue-done";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeQueues } from "@/hooks/use-prime-queues";
import type { PrimeQueueId } from "@/lib/prime/queues";
import { useOrderStore } from "@/store/use-order-store";

/**
 * The «معالجة» / «راجع» list with no rows: a clear "all done" and the way back
 * to the list, or placeholders while the queue's orders are still arriving.
 */
export function PrimeQueueEmpty({ queue }: { queue: PrimeQueueId }) {
    const { t } = useLanguage();
    const { queues } = usePrimeQueues();
    const setPrimeQueue = useOrderStore((s) => s.setPrimeQueue);
    if (!queues || queues[queue].orderIds.length > 0) {
        return (
            <div className="space-y-3" aria-busy="true" aria-live="polite">
                {[0, 1, 2].map((i) => (
                    <div key={i} className="h-24 w-full animate-pulse rounded-2xl bg-muted/20" />
                ))}
            </div>
        );
    }
    return (
        <div data-prime-queue-empty={queue}>
            <QueueDone
                title={t(`orders.primeQueue.${queue}.empty`)}
                hint={t(`orders.primeQueue.${queue}.emptyHint`)}
                onBack={() => setPrimeQueue(null)}
            />
        </div>
    );
}
