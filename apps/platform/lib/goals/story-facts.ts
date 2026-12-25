import type { ShopRecords } from "./records";
import { stageOf, type ShopRoad } from "./shop-road";

export type StoryFactId = "day" | "hour" | "week" | "month" | "stage";

/** One number of the shop that is worth a story. */
export interface StoryFact {
    id: StoryFactId;
    number: number;
}

/** What a shop has to tell, the strongest first: the stage it reached, then its records. */
export function storyFacts(records: ShopRecords | null, road: ShopRoad | null): StoryFact[] {
    const stage = road?.stages[stageOf(road) - 1];
    const facts: (StoryFact | null)[] = [
        stage ? { id: "stage", number: stage.at } : null,
        ...(["day", "hour", "week", "month"] as const).map((id) => {
            const record = records?.[id];
            return record ? { id, number: record.orders } : null;
        }),
    ];
    return facts.filter((fact) => fact !== null);
}
