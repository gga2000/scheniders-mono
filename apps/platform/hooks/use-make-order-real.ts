"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { makeTestOrderRealAction } from "@/app/actions/test-order";
import { useAuth } from "@/hooks/use-auth";
import { DISPATCH_QUEUE_KEY } from "@/hooks/use-dispatch-queue";
import { useLanguage } from "@/hooks/use-language";
import { catchUpAfterOwnWrite, orderKeys, patchRow } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import { activityLogger } from "@/lib/activity-logger";
import { freshAccessToken } from "@/lib/authed-fetch";
import { ORDERS_AGGREGATES_KEY } from "@/lib/orders/aggregates-read";
import { reportError } from "@/lib/report-error";
import type { Order } from "@/types/order";

/** Turns the owner's own test order into a real one, on every list that shows it. */
export function useMakeOrderReal(orderId: string) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            const answer = await makeTestOrderRealAction(orderId, await freshAccessToken());
            if (!answer.success) throw new Error("the test order was not made real");
            return answer.order;
        },
        onSuccess: (order) => {
            queryClient.setQueriesData<Order[]>({ queryKey: orderKeys.lists() }, (rows) => patchRow(rows, order));
            // It counts from here on: in the page's totals, and on the print desk when it is confirmed already.
            void queryClient.invalidateQueries({ queryKey: ORDERS_AGGREGATES_KEY });
            void queryClient.invalidateQueries({ queryKey: DISPATCH_QUEUE_KEY });
            void activityLogger.log(
                {
                    action: "order.edit",
                    entityType: "order",
                    entityId: order.id,
                    details: { order_id: order.order_id, note: "The owner's own test order was made a real one" },
                },
                tenantId,
            );
            toast.success(t("orders.ownTest.madeReal"), t("orders.ownTest.madeRealBody"));
        },
        onError: (error) => {
            reportError(error);
            toast.error(t("orders.ownTest.failed"), t("orders.ownTest.failedBody"));
        },
        // A refusal is mostly a colleague who was first: the read shows it.
        onSettled: () => void catchUpAfterOwnWrite(queryClient, tenantId, { source: "madeReal" }),
    });
}
