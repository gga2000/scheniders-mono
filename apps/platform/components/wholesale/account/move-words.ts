import { shortDay } from "@/lib/wholesale/days";
import { goodsInLines } from "@/lib/wholesale/goods";
import type { Move } from "@/lib/wholesale/schemas";
import type { T } from "@/lib/wholesale/words";
import { formatCount } from "@/lib/utils";
import { methodName } from "../pay-methods";

/** «قائمة 1037», «دفعة», «رجّع بضاعة», «حساب سابق». */
export function moveName(t: T, move: Pick<Move, "kind" | "list_no">): string {
    if (move.kind === "list") return t("wholesale.move.list", { no: String(move.list_no ?? "") });
    return t(move.kind === "pay" ? "wholesale.pay" : move.kind === "back" ? "wholesale.move.back" : "wholesale.move.open");
}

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
