import type { Ref } from "react";
import { Check } from "lucide-react";
import { fullDay } from "@/lib/wholesale/days";
import { METHOD_NAME } from "@/lib/wholesale/messages";
import { PAPER } from "@/lib/wholesale/paper-words";
import type { Paper } from "@/lib/wholesale/schemas";
import { money, Sheet, SheetHead, standing } from "./sheet";

/** The receipt of a payment: how much, which lists it closed, and what is left. */
export function ReceiptSheet({ ref, paper, merchant }: { ref?: Ref<HTMLDivElement>; paper: Paper; merchant: string }) {
    const end = standing(paper.after);
    return (
        <Sheet ref={ref} className="wsp-receipt" crossed={paper.voided && PAPER.voidReceipt}>
            <SheetHead merchant={merchant} day={fullDay(paper.day)} />
            <span className="wsp-tick"><Check strokeWidth={3} aria-hidden="true" /></span>
            <p className="wsp-from">{PAPER.receivedFrom} {paper.shop.name}</p>
            <p className="wsp-big">{money(paper.amount)}</p>
            <p className="wsp-dim">{PAPER.currency}{paper.method && ` · ${METHOD_NAME[paper.method]}`}</p>
            {!paper.voided && (
                <>
                    {paper.closed && paper.closed.length > 0 && (
                        <ul className="wsp-closed wsp-dim">
                            {paper.closed.map((debt, i) => <li key={i} className="wsp-row"><span>{debt.kind === "sold" ? PAPER.sold : debt.list_no === null ? PAPER.oldAccount : `${PAPER.list} ${debt.list_no}`}{debt.left === 0 && ` ${PAPER.settled}`}</span><span>{money(debt.paid)}</span></li>)}
                        </ul>
                    )}
                    <div className="wsp-row wsp-cut"><span>{end.amount !== null && paper.after > 0 ? PAPER.leftOnYou : end.words}</span>{end.amount !== null && <b>{money(end.amount)}</b>}</div>
                </>
            )}
        </Sheet>
    );
}
