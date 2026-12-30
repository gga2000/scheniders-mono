import { daysAgo } from "./days";
import type { Account, Move } from "./schemas";

export interface StatementLine {
    move: Move;
    /** What it added, and what it took off. */
    adds: number;
    takes: number;
    balance: number;
}

/** The account as the shop reads it: what stands, the oldest first. `lastDays` keeps the newest, and says what was owed before them. */
export function statementOf(account: Pick<Account, "moves" | "today">, lastDays: number | null): { earlier: number | null; lines: StatementLine[]; balance: number } {
    const all = account.moves.filter((m) => !m.voided).map((move): StatementLine => {
        const adds = move.kind === "list" || move.kind === "open";
        return { move, adds: adds ? move.amount : 0, takes: adds ? 0 : move.amount, balance: move.balance ?? 0 };
    });
    const first = lastDays === null ? 0 : all.findIndex((l) => daysAgo(account.today, l.move.day) <= lastDays);
    const from = first === -1 ? all.length : first;
    return { earlier: from > 0 ? all[from - 1].balance : null, lines: all.slice(from), balance: all.at(-1)?.balance ?? 0 };
}
