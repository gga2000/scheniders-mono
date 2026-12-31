import { shortDay } from "@/lib/wholesale/days";
import { goodsInLines } from "@/lib/wholesale/goods";
import type { Move } from "@/lib/wholesale/schemas";
import type { T } from "@/lib/wholesale/words";
import { formatCount } from "@/lib/utils";
import { methodName } from "../pay-methods";

const NAME: Record<Move["kind"], string> = {
    open: "wholesale.move.open",
    list: "wholesale.move.list",
    pay: "wholesale.pay",
    back: "wholesale.move.back",
    trial: "wholesale.move.trial",
    sold: "wholesale.move.sold",
    tback: "wholesale.move.tback",
};

/** «قائمة 1037», «دفعة», «رجّع بضاعة», «انباع من التصريف». */
export const moveName = (t: T, move: Pick<Move, "kind" | "list_no">): string => t(NAME[move.kind], { no: String(move.list_no ?? "") });

/** The small line under a move: what is in it, and what became of it. */
export function moveDetail(t: T, move: Move): string {
    const what = move.kind === "open" ? t("wholesale.move.openSub") : move.kind === "pay" ? methodName(t, move.method) : goodsInLines(move.lines);
    return [
        what,
        move.moved_from && t("wholesale.move.from", { name: move.moved_from.name }),
        move.was_amount !== null && t("wholesale.move.was", { amount: formatCount(move.was_amount) }),
        !move.voided && move.due_on && t("wholesale.move.due", { day: shortDay(move.due_on) }),
        !move.voided && move.owed > 0 && move.owed < move.amount && t("wholesale.move.left", { amount: formatCount(move.owed) }),
        move.note,
    ].filter(Boolean).join(t("wholesale.comma"));
}
