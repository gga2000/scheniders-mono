"use client";

import { AnimatePresence } from "framer-motion";
import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { BottomSheetContent, BottomSheetGrip, Dialog, DialogTitle } from "@scheniders/ui/dialog";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { BIG_DIGITS } from "@/components/mobile/orders/open-order/parts";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { FinancialValue } from "@/components/ui/financial-value";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import { getDropdownItemStyle } from "@/lib/order-format-utils";
import { orderListTotal } from "@/lib/order-money";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { runResults, type OrderRun } from "@/lib/orders/order-run";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";

const BUTTON = "flex min-h-[62px] w-full items-center justify-center rounded-[22px] px-4 text-[19px] font-extrabold active:scale-[0.99]";

function ResultRow({ icon, tile, label, detail, count }: { icon: ReactNode; tile: string; label: string; detail?: ReactNode; count: number }) {
    return (
        <li className="flex min-h-[60px] items-center gap-3 px-2.5">
            <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[14px] [&_svg]:h-5 [&_svg]:w-5", tile)}>{icon}</span>
            <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold leading-snug">{label}</span>
                {detail}
            </span>
            <span className={cn(BIG_DIGITS, "min-w-9 text-center text-[26px] font-extrabold leading-none")}>{count}</span>
        </li>
    );
}

interface RunFinishProps {
    /** The run, once no order of it is open. */
    run: OrderRun | null;
    orders: readonly Order[];
    /** How many still wait. */
    rest: number;
    onAgain: () => void;
    onClose: () => void;
}

/** After the last order: how many are done, what they came to, and the ones left for the end. */
export function RunFinish({ run, orders, rest, onAgain, onClose }: RunFinishProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const statusLabel = useStatusLabel();

    const results = run ? runResults(run) : [];
    const done = results.reduce((sum, result) => sum + result.ids.length, 0);
    const confirmed = new Set(results.find((result) => result.status === "confirmed")?.ids);
    const confirmedTotal = orders.reduce((sum, order) => (confirmed.has(order.id) ? sum + orderListTotal(order) : sum), 0);
    const gold = { background: PHONE_LOOK.gold, color: PHONE_LOOK.ink };

    return (
        <Dialog open={run !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
            <AnimatePresence>
                {run && (
                    <BottomSheetContent
                        flush
                        onClose={onClose}
                        aria-describedby={undefined}
                        data-testid="phone-run-finish"
                        className={cn(balooArabic.variable, balooDigits.variable, "max-h-[94dvh] border-0 text-white")}
                        style={{ background: PHONE_LOOK.red }}
                    >
                        <BottomSheetGrip className="shrink-0 px-6 pb-5 pt-2.5">
                            <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-white/35" />
                            <div dir={dir} className="mt-5 flex items-end justify-between gap-4">
                                <div className="min-w-0">
                                    <DialogTitle className={cn(PHONE_DISPLAY, "text-[34px] font-bold leading-tight tracking-normal text-white")}>{t(rest > 0 ? "phone.run.pause" : "phone.run.done")}</DialogTitle>
                                    <p className="mt-0.5 text-[16px] font-medium text-white/80">{t("phone.run.answered")}</p>
                                </div>
                                <p className={cn(BIG_DIGITS, "text-[96px] font-extrabold leading-[0.8] tracking-tight")}>{done}</p>
                            </div>
                        </BottomSheetGrip>
                        <div dir={dir} className="min-h-0 flex-1 overflow-y-auto rounded-t-[28px] px-3 pt-3" style={{ background: PHONE_LOOK.ink, paddingBottom: "max(0.875rem, env(safe-area-inset-bottom))" }}>
                            <ul>
                                {results.map(({ status, ids }) => (
                                    <ResultRow
                                        key={status}
                                        icon={<OrderStatusIcon status={status} />}
                                        tile={getDropdownItemStyle(status)}
                                        label={statusLabel(status)}
                                        detail={status === "confirmed" && <FinancialValue amount={confirmedTotal} className="text-[15px] font-semibold text-white/75 tabular-nums" iconClassName="text-white/75" iconSize={16} />}
                                        count={ids.length}
                                    />
                                ))}
                                {rest > 0 && <ResultRow icon={<Clock />} tile="bg-white/12 text-white" label={t("phone.run.rest")} count={rest} />}
                            </ul>
                            <div className="mt-3 space-y-2">
                                {rest > 0 && <button type="button" onClick={onAgain} data-testid="phone-run-again" className={BUTTON} style={gold}>{t("phone.run.again")}</button>}
                                <button type="button" onClick={onClose} className={cn(BUTTON, rest > 0 && "min-h-[52px] text-[17px] font-bold text-white/80")} style={rest > 0 ? undefined : gold}>{t("phone.run.close")}</button>
                            </div>
                        </div>
                    </BottomSheetContent>
                )}
            </AnimatePresence>
        </Dialog>
    );
}
