"use client";

import type { WholesaleWindow } from "../window-context";
import { BackWindow } from "./back-window";
import { BillWindow } from "./bill/bill-window";
import { BilledWindow } from "./billed-window";
import { CashWindow } from "./cash-window";
import { CountWindow } from "./count-window";
import { FixWindow } from "./fix-window";
import { FreshWindow } from "./fresh/fresh-window";
import { GoalWindow } from "./goal-window";
import { ListWindow } from "./list/list-window";
import { MessageWindow } from "./message-window";
import { NeedWindow } from "./need/need-window";
import { OweWindow } from "./owe-window";
import { PaperWindow } from "./paper-window";
import { PayBillWindow } from "./pay-bill-window";
import { PayWindow } from "./pay-window";
import { PlanWindow } from "./plan-window";
import { PromiseWindow } from "./promise-window";
import { RateWindow } from "./rate-window";
import { ShopWindow } from "./shop-window";
import { ShutterWindow } from "./shutter-window";
import { StatementWindow } from "./statement-window";

/** The one window that is open. Each starts fresh: opening another closes it. */
export function WholesaleWindows({ shown, onClose }: { shown: WholesaleWindow | null; onClose: () => void }) {
    if (!shown) return null;
    switch (shown.kind) {
        case "shop": return <ShopWindow key={shown.shopId ?? "new"} shopId={shown.shopId} onClose={onClose} />;
        case "list": return <ListWindow key={`${shown.shopId}:${shown.editId}:${shown.asked?.id}`} shopId={shown.shopId} editId={shown.editId} asked={shown.asked} likeLast={shown.likeLast} onClose={onClose} />;
        case "pay": return <PayWindow key={shown.shopId ?? "any"} shopId={shown.shopId} onClose={onClose} />;
        case "paper": return <PaperWindow key={shown.moveId} moveId={shown.moveId} fresh={shown.fresh} counted={shown.counted} onClose={onClose} />;
        case "fix": return <FixWindow key={shown.move.id} shopId={shown.shopId} move={shown.move} onClose={onClose} />;
        case "count": return <CountWindow key={shown.shopId} shopId={shown.shopId} onClose={onClose} />;
        case "rate": return <RateWindow onClose={onClose} />;
        case "shutter": return <ShutterWindow onClose={onClose} />;
        case "fresh": return <FreshWindow onClose={onClose} />;
        case "back": return <BackWindow key={shown.shopId} shopId={shown.shopId} onClose={onClose} />;
        case "statement": return <StatementWindow key={shown.shopId} shopId={shown.shopId} onClose={onClose} />;
        case "message": return <MessageWindow key={`${shown.shopId}:${shown.about}`} shopId={shown.shopId} about={shown.about} onClose={onClose} />;
        case "plan": return <PlanWindow key={shown.shopId} shopId={shown.shopId} onClose={onClose} />;
        case "promise": return <PromiseWindow key={shown.shopId} shopId={shown.shopId} onClose={onClose} />;
        case "bill": return <BillWindow key={shown.editId ?? "new"} editId={shown.editId} onClose={onClose} />;
        case "billed": return <BilledWindow key={shown.billId} billId={shown.billId} fresh={shown.fresh} onClose={onClose} />;
        case "payBill": return <PayBillWindow key={shown.billId} billId={shown.billId} onClose={onClose} />;
        case "owe": return <OweWindow key={shown.editId ?? "new"} editId={shown.editId} onClose={onClose} />;
        case "cash": return <CashWindow onClose={onClose} />;
        case "need": return <NeedWindow key={`${shown.amount}:${shown.byOn}`} amount={shown.amount} byOn={shown.byOn} onClose={onClose} />;
        case "goal": return <GoalWindow onClose={onClose} />;
    }
}
