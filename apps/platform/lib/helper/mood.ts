import type { HelperCardState, HelperLine } from "@/store/use-helper-store";

export type BimoMood = "hi" | "listen" | "think" | "done" | "sorry";

/** Bimo's face in the panel's header: what the last answer came to, or that someone is typing. */
export function moodOf(last: HelperLine | undefined, cardStates: Record<string, HelperCardState>, typing: boolean): BimoMood {
    if (last?.from === "me" || last?.writing) return "think";
    if (typing) return "listen";
    if (!last) return "hi";
    if (last.error) return "sorry";
    const steps = last.cards.map((card) => (card.kind === "change" ? cardStates[card.token]?.step : undefined));
    if (steps.includes("refused")) return "sorry";
    return steps.includes("done") ? "done" : "hi";
}
