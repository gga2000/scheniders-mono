import { History } from "lucide-react";
import { DraftNote } from "../draft-note";
import type { OrderDetailsView } from "./use-order-details-model";

/** Says that the open edit is an earlier one whose page was gone before it was saved (hooks/use-kept-order-edit). */
export function OrderEditBroughtBack({ m, className }: { m: OrderDetailsView; className?: string }) {
    const { t, broughtBack, handleCancel } = m;
    if (!broughtBack) return null;
    const changed = broughtBack === "order-changed";
    return (
        <DraftNote
            icon={<History className={changed ? "w-4 h-4 text-amber-600 shrink-0" : "w-4 h-4 text-blue-600 shrink-0"} />}
            text={t(changed ? "orderEdit.broughtBackChanged" : "orderEdit.broughtBack")}
            action={t("orderEdit.drop")}
            onAction={handleCancel}
            tone={changed ? "warning" : "info"}
            className={className}
        />
    );
}
