import type { Meta, StoryObj } from "@storybook/nextjs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@scheniders/ui/dialog";
import { LanguageProvider } from "@/components/providers/language-provider";
import { GuideNote } from "@/components/merchant-guide/guide-note";

/**
 * Concept A of the card placement board (29 Nov): the guide's note rests at
 * the bottom left, the page keeps room under its last row so it scrolls clear
 * of the note, and a window the page opens («طلب جديد») gets the whole screen
 * while the note steps aside.
 */
const ROWS = ["تجربة حسين", "تجربة زينب", "تجربة زينب", "تجربة أحمد", "حسين علي", "زينب كريم"];

function Frame({ windowOpen }: { windowOpen: boolean }) {
    return (
        <LanguageProvider>
            <div className="min-h-screen bg-[#F4F2EE] p-8">
                <Dialog defaultOpen={windowOpen}>
                    <DialogTrigger className="mb-4 rounded-full bg-neutral-900 px-5 py-2 text-sm font-bold text-white">طلب جديد</DialogTrigger>
                    <DialogContent className="max-w-2xl bg-white">
                        <DialogHeader>
                            <DialogTitle>طلب جديد</DialogTitle>
                        </DialogHeader>
                        <div className="grid gap-3 py-4">
                            <div className="h-10 rounded-lg bg-neutral-100" />
                            <div className="h-10 rounded-lg bg-neutral-100" />
                            <div className="h-24 rounded-lg bg-neutral-100" />
                        </div>
                    </DialogContent>
                </Dialog>
                <div className="grid gap-3">
                    {ROWS.map((name, i) => (
                        <div key={i} data-testid="order-row" className="flex h-28 items-center justify-between rounded-2xl bg-white px-6 shadow-sm">
                            <span className="font-bold">{name}</span>
                            <span className="text-lg font-bold">35,000 د.ع</span>
                        </div>
                    ))}
                </div>
                <GuideNote
                    line="fo.offer"
                    title="أول طلب إلك"
                    body="3 طلبات تجربة، عليها ختم «تجربة». ما توصل لزبون ولا لمندوب."
                    locale="ar"
                    soundOn={false}
                    onToggleSound={() => {}}
                    pillLeft={24}
                    primary={{ label: "يلا", onClick: () => {} }}
                    secondary={{ label: "بعدين", onClick: () => {} }}
                />
            </div>
        </LanguageProvider>
    );
}

const meta = {
    title: "Merchant guide/Card steps aside",
    component: Frame,
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** No window open: the note rests at the bottom left; scrolled down, the last order sits above it. */
export const NoteOnPage: Story = { args: { windowOpen: false } };

/** «طلب جديد» open: the note steps aside until the window closes. */
export const WindowOpen: Story = { args: { windowOpen: true } };
