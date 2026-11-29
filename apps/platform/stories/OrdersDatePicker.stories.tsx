import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";
import { OrdersDatePicker } from "@/components/orders/date-picker/orders-date-picker";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { presetRange, weekday, weekStartFor, type DatePreset } from "@/lib/orders/date-presets";

/** A busy shop's orders per day over the last year: quieter on Fridays, busier lately. */
function ordersPerDay(from: string, to: string): Record<string, number> {
    const counts: Record<string, number> = {};
    for (let day = from, i = 0; day <= to; day = addDaysToDayKey(day, 1), i++) {
        const wave = 10 + 6 * Math.sin(i / 9) + ((i * 7919) % 11);
        counts[day] = Math.round(weekday(day) === 5 ? wave * 0.35 : wave + i / 40);
    }
    return counts;
}

function Picker({ wide, preset }: { wide: boolean; preset: DatePreset | null }) {
    const today = baghdadDayKey();
    const weekStart = weekStartFor("ar");
    const range = preset ? presetRange(preset, today, weekStart) : null;
    const [client] = useState(() => {
        const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
        const yearAgo = presetRange("pastYear", today, weekStart)[0];
        // The stories' signed-in stub has no shop, so the picker asks under no tenant.
        c.setQueryData(["orders-per-day", undefined, yearAgo, today], ordersPerDay(yearAgo, today));
        return c;
    });
    // The picker opens expanded or not as this browser last left it.
    useState(() => {
        try {
            window.localStorage.setItem("ordersDatePickerWide", wide ? "1" : "0");
        } catch {
            // Storage blocked: the story opens narrow.
        }
        return null;
    });
    const [chosen, setChosen] = useState<string>("");
    return (
        <QueryClientProvider client={client}>
            <LanguageProvider>
                <div className="min-h-screen bg-[var(--background)] p-10">
                    <OrdersDatePicker
                        dateFrom={range?.[0]}
                        dateTo={range?.[1]}
                        preset={preset}
                        onDateChange={(from, to, picked) => setChosen(from ? `${from} → ${to} (${picked})` : "all")}
                    />
                    <p className="mt-6 font-mono text-xs text-muted-foreground">{chosen}</p>
                </div>
            </LanguageProvider>
        </QueryClientProvider>
    );
}

const meta: Meta<typeof Picker> = { title: "Orders/Date picker", component: Picker, parameters: { layout: "fullscreen" } };
export default meta;
type Story = StoryObj<typeof Picker>;

/** The everyday picker: picks down the side, one month. */
export const Normal: Story = { args: { wide: false, preset: "last7" } };

/** «كبّر»: two months, a bar under each day and a count on every pick. */
export const Expanded: Story = { args: { wide: true, preset: "last7" } };

/** A pick under «المزيد» opens with the extra picks showing. */
export const ExtraPick: Story = { args: { wide: false, preset: "last30" } };

/** Nothing chosen yet: every order. */
export const AllOrders: Story = { args: { wide: false, preset: null } };
