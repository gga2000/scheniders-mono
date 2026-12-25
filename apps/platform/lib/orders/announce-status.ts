import { toast } from "@/hooks/use-toast";
import type { Order } from "@/types/order";

/**
 * Says an order took a new status, with an Undo when there is a status to go
 * back to. `customer` names whose order it was, for a screen that may already
 * show the next one: the message is then the name and the status, nothing else.
 */
export function announceStatus(t: (key: string) => string, status: Order["status"], undo?: () => void, customer?: string): void {
    const label = t(`orders.status.${status}`);
    toast.success(customer || t("toast.statusUpdated"), {
        description: customer ? label : t("toast.statusUpdatedDesc").replace("{status}", label),
        action: undo && { label: t("toast.undo"), onClick: undo },
    });
}
