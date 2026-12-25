import type { Mood } from "@/lib/helper/face";
import type { HelperCardState, HelperLine } from "@/store/use-helper-store";

/** What Bimo's face shows for where the conversation is, and for what became of the changes he prepared. */
export function moodOf(last: HelperLine | undefined, listening: boolean, cardStates: Record<string, HelperCardState>): Mood {
    const answer = last?.from === "helper" ? last : null;
    if (answer?.writing) return answer.text.trim() || answer.cards.length > 0 ? "read" : "think";
    if (listening) return "listen";
    if (answer?.error || answer?.nothing) return "sorry";
    // A change is no win while it only waits: he is glad once the person tapped and it is made.
    const changes = answer?.cards.flatMap((card) => (card.kind === "change" ? [cardStates[card.token]?.step ?? "waiting"] : [])) ?? [];
    if (changes.length > 0) return changes.includes("done") ? "done" : changes.includes("refused") ? "sorry" : "idle";
    // Not known: the person stopped him half way, and that is nothing to be glad about.
    return answer?.nothing === false ? "done" : "idle";
}
