import type { Meta, StoryObj } from "@storybook/nextjs";
import { BimoLogo } from "@/components/helper/bimo-logo";

/** Bimo, Fermi's helper: his five moods, and the heavier cut for small places. */
function Moods() {
    return (
        <div className="flex items-end gap-4 p-6">
            {(["hi", "listen", "think", "done", "sorry"] as const).map((mood) => (
                <BimoLogo key={mood} mood={mood} lively className="h-28 w-28" />
            ))}
            {["h-8 w-8", "h-7 w-7", "h-5 w-5"].map((size) => (
                <BimoLogo key={size} small className={size} />
            ))}
        </div>
    );
}

const meta = { title: "Helper/Bimo", component: Moods } satisfies Meta<typeof Moods>;
export default meta;
export const AllMoods: StoryObj<typeof meta> = {};
