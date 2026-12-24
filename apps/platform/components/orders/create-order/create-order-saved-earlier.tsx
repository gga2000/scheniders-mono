import { AlertTriangle } from "lucide-react";
import type { CreateOrderModel } from "./use-create-order-model";

/** Says that an earlier press already saved an order, before the form was changed, and what can be done now. */
export function CreateOrderSavedEarlier({ m }: { m: CreateOrderModel }) {
    const { t, savedEarlier, isCreating, openSavedEarlier, saveAsNewOrder } = m;
    if (!savedEarlier) return null;
    const button = "min-h-9 rounded-lg border border-amber-300 px-3 py-1.5 font-semibold hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/40 dark:hover:bg-amber-500/20";
    return (
        <div role="alert" className="mx-6 mb-2 mt-1 shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <p className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {t("orders.create.savedEarlier", { id: savedEarlier.number })}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={button} disabled={isCreating} onClick={openSavedEarlier}>
                    {t("orders.create.savedEarlierOpen", { id: savedEarlier.number })}
                </button>
                <button type="button" className={button} disabled={isCreating} onClick={() => void saveAsNewOrder()}>
                    {t("orders.create.savedEarlierNew")}
                </button>
            </div>
        </div>
    );
}
