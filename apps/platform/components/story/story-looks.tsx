"use client";

import { useMemo } from "react";
import { looksOf, STORY_LOOKS, type WinStory } from "@/lib/goals/draw-win-story";
import { cn } from "@/lib/utils";
import { StoryCard } from "./story-card";

export type StoryPictures = Pick<WinStory, "logo" | "photo" | "stage">;

/** One number in every look it has. Empty frames until its pictures are there. */
export function StoryLooks({ shop, title, number, words, address, pictures }: Omit<WinStory, "family" | keyof StoryPictures> & {
    pictures: StoryPictures | undefined;
}) {
    // The same object while nothing in it changed: a new one is a new drawing.
    const story = useMemo(
        () => (pictures ? { shop, title, number, words, address, ...pictures } : null),
        [pictures, shop, title, number, words, address],
    );
    const looks = story ? looksOf(story) : STORY_LOOKS;
    return (
        <div className={cn("mt-5 flex pb-1", looks.length === 3 ? "justify-between" : "justify-evenly")}>
            {looks.map((look) => (
                // As big as the window has room for with its buttons still in sight.
                <div key={look} className="w-[min(270px,calc((90dvh-262px)*0.5625))]">
                    {story ? <StoryCard look={look} story={story} /> : <div className="aspect-[9/16] w-full animate-pulse rounded-[22px] bg-[var(--card-border)]" />}
                </div>
            ))}
        </div>
    );
}
