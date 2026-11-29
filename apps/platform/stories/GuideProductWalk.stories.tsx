import type { Meta, StoryObj } from "@storybook/nextjs";
import { LanguageProvider } from "@/components/providers/language-provider";
import { GuideProductWalk } from "@/components/merchant-guide/guide-product-walk";
import { productWalkStage, type ProductWalkDraft } from "@/lib/merchant-guide/product-walk";

/**
 * The first product's five stops inside the guide card, drawn at the card's
 * own width (360px with 16px inside). With four ticks the stops used to wrap
 * and «حفظ» sat on a line of its own (new-merchant test, 29 Nov).
 */
const PHOTO =
    "data:image/svg+xml;utf8," +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#c62828"/></svg>');

function Frame({ draft }: { draft: ProductWalkDraft | null }) {
    return (
        <LanguageProvider>
            <div className="grid min-h-screen place-items-center bg-[#F4F2EE]">
                <div data-testid="walk-card" className="w-[360px] rounded-[20px] bg-neutral-900 p-4 text-white">
                    <GuideProductWalk draft={draft} stage={productWalkStage(draft)} />
                </div>
            </div>
        </LanguageProvider>
    );
}

const meta = {
    title: "Merchant guide/First product stops",
    component: Frame,
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing typed yet: the light is on the name. */
export const Start: Story = { args: { draft: null } };

/** Name, photo and price in: the light is on the stock. */
export const OnStock: Story = { args: { draft: { name: "حقيبة يد جلد أحمر", imageUrl: PHOTO, price: 35000, stock: 0 } } };

/** Everything in: four ticks and the light on «حفظ», the widest the row gets. */
export const OnSave: Story = { args: { draft: { name: "حقيبة يد جلد أحمر", imageUrl: PHOTO, price: 35000, stock: 12 } } };
