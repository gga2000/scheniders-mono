import { ArrowLeftRight, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** The refund or replacement a returned piece belongs to: tap its number to open it. */
export function AfterSaleOrderLink({ child, onOpenOrder }: {
    child: { id: string; order_id: string; is_return: boolean | null };
    onOpenOrder?: (orderId: string) => void;
}) {
    const Icon = child.is_return ? Undo2 : ArrowLeftRight;
    return (
        <button
            type="button"
            onClick={() => onOpenOrder?.(child.id)}
            className={cn(
                "inline-flex items-center gap-1 font-semibold hover:underline",
                child.is_return ? "text-rose-700 dark:text-rose-300" : "text-violet-700 dark:text-violet-300",
            )}
        >
            <Icon className="h-3 w-3" aria-hidden="true" />
            {child.order_id}
        </button>
    );
}
