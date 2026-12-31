import type { Ref } from "react";
import { trialOf } from "@/lib/wholesale/account-view";
import { fullDay, shortDay } from "@/lib/wholesale/days";
import { PAPER, paperCity, paperPieces } from "@/lib/wholesale/paper-words";
import type { StatementLine, statementOf } from "@/lib/wholesale/statement";
import type { Account } from "@/lib/wholesale/schemas";
import { money, Sheet, SheetHead, standing } from "./sheet";

const nameOf = ({ kind, list_no }: StatementLine["move"]) => (kind === "list" ? `${PAPER.list} ${list_no}` : kind === "sold" ? PAPER.sold : kind === "pay" ? PAPER.pay : kind === "back" ? PAPER.back : PAPER.oldAccount);
/** Under zero the shop has money with him: the sign stands before the number. */
const left = (balance: number) => <bdi dir="ltr">{balance < 0 ? "−" : ""}{Math.abs(balance).toLocaleString("en-US")}</bdi>;

/** Every move of one shop, line by line, for the two to sit over. */
export function StatementSheet({ ref, account, statement, merchant }: { ref?: Ref<HTMLDivElement>; account: Account; statement: ReturnType<typeof statementOf>; merchant: string }) {
    const { shop, today } = account;
    const end = standing(statement.balance);
    const trial = trialOf(account.trial);
    return (
        <Sheet ref={ref} className="wsp-statement">
            <SheetHead merchant={merchant} title={PAPER.statement} day={fullDay(today)} />
            <p>{PAPER.to}: <b>{shop.name}</b>{shop.city && `، ${paperCity(shop.city)}`}</p>
            <table>
                <thead><tr><th>{PAPER.day}</th><th>{PAPER.move}</th><th>{PAPER.onYou}</th><th>{PAPER.paid}</th><th>{PAPER.left}</th></tr></thead>
                <tbody>
                    {statement.earlier !== null && <tr><td /><td>{PAPER.earlier}</td><td /><td /><td>{left(statement.earlier)}</td></tr>}
                    {statement.lines.map(({ move, adds, takes, balance }) => (
                        <tr key={move.id}>
                            <td><bdi dir="ltr">{shortDay(move.day)}</bdi></td>
                            <td>{nameOf(move)}</td>
                            <td>{adds > 0 && money(adds)}</td>
                            <td>{takes > 0 && money(takes)}</td>
                            <td>{left(balance)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="wsp-end"><span>{end.words}</span>{end.amount !== null && <b>{money(end.amount)}</b>}</div>
            {trial.pieces > 0 && <div className="wsp-row"><span>{PAPER.onTrial}</span><b>{paperPieces(trial.pieces)}</b></div>}
        </Sheet>
    );
}
