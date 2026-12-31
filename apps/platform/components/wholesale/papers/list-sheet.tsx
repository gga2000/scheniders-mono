import type { Ref } from "react";
import { DOZEN } from "@scheniders/shared/wholesale";
import { fullDay } from "@/lib/wholesale/days";
import { PAPER, paperCity, paperName, paperPieces } from "@/lib/wholesale/paper-words";
import type { Paper } from "@/lib/wholesale/schemas";
import { money, Sheet, SheetHead, standing } from "./sheet";

/** The list as everyone in the market knows it: a sale, goods left on trial, or what a count found sold of them. */
export function ListSheet({ ref, paper, merchant }: { ref?: Ref<HTMLDivElement>; paper: Paper; merchant: string }) {
    const { shop } = paper;
    const end = standing(paper.after);
    const trial = paper.kind === "trial";
    /** Goods on trial leave the account as it is; it is said only when money came with them. */
    const account = !trial || paper.paid > 0;
    return (
        <Sheet ref={ref} crossed={paper.voided && PAPER.void}>
            <SheetHead merchant={merchant} title={paperName(paper)} day={fullDay(paper.day)} />
            <p>{PAPER.to}: <b>{shop.name}</b>{shop.city && `، ${paperCity(shop.city)}`}</p>
            <table>
                <thead><tr><th>{PAPER.goods}</th><th>{PAPER.count}</th><th>{PAPER.price}</th><th>{PAPER.amount}</th></tr></thead>
                <tbody>
                    {paper.lines.map((line, i) => (
                        <tr key={i}>
                            <td><bdi>{line.name}</bdi></td>
                            <td>{paperPieces(line.qty)}{line.qty >= DOZEN && <small>{money(line.qty)} {PAPER.piece}</small>}</td>
                            <td>{money(line.price)}</td>
                            <td>{money(line.qty * line.price)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {paper.off > 0 && <div className="wsp-row"><span>{PAPER.off}</span><b>{money(paper.off)}</b></div>}
            <div className="wsp-row"><span>{paper.kind === "sold" ? PAPER.totalSold : PAPER.total}</span><b>{money(paper.amount)}</b></div>
            {!paper.voided && (
                <>
                    {trial && <div className="wsp-end"><span>{PAPER.trial}</span><b>{PAPER.trialRule}</b></div>}
                    {account && paper.before !== 0 && <div className="wsp-row"><span>{paper.before < 0 ? PAPER.beforeHis : PAPER.before}</span><b>{money(Math.abs(paper.before))}</b></div>}
                    {paper.paid > 0 && <div className="wsp-row"><span>{PAPER.paid}</span><b>{money(paper.paid)}</b></div>}
                    {account && <div className="wsp-end"><span>{end.words}</span>{end.amount !== null && <b>{money(end.amount)}</b>}</div>}
                    {paper.due_on && <div className="wsp-row"><span>{PAPER.due}</span><b><bdi dir="ltr">{fullDay(paper.due_on)}</bdi></b></div>}
                </>
            )}
            {paper.note && <p className="wsp-note">{paper.note}</p>}
        </Sheet>
    );
}
