import type { Meta, StoryObj } from "@storybook/nextjs";
import { BimoFace } from "@/components/helper/bimo-face";
import { BimoMark } from "@/components/helper/bimo-mark";
import { LanguageProvider } from "@/components/providers/language-provider";
import { MOODS } from "@/lib/helper/bimo/moods";

/** Bimo on his own. Pick another mood in the controls and watch him flow into it; type words and his eyes follow; poke, stroke or pull him. */
const meta = {
    title: "Helper/Bimo",
    component: BimoFace,
    args: { mood: "idle", words: "", decided: 0 },
    argTypes: { mood: { control: "select", options: Object.keys(MOODS) } },
    decorators: [
        (Story) => (
            <LanguageProvider>
                <div className="relative flex h-[800px] w-[440px] flex-col bg-[#111111]">
                    <Story />
                </div>
            </LanguageProvider>
        ),
    ],
} satisfies Meta<typeof BimoFace>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Calm: Story = {};
export const Reads: Story = { args: { mood: "read" } };
export const Listens: Story = { args: { mood: "listen" } };
export const Thinks: Story = { args: { mood: "think" } };

/** His button in the top bar, light and dark, at its own size and large enough to look at. */
export const Mark: Story = {
    render: () => (
        <>
            {["bg-white", "dark bg-[#1E1E1E]"].map((bar) => (
                <div key={bar} className={`group flex flex-1 items-center justify-center gap-10 ${bar}`}>
                    <BimoMark className="h-[38px] w-[38px]" />
                    <BimoMark className="h-40 w-40" />
                </div>
            ))}
        </>
    ),
};
