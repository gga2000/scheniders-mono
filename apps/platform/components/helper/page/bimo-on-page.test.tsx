// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Saying } from "@/lib/helper/bimo/page/tunes";

const heard = vi.hoisted(() => ({ sing: vi.fn(async () => {}), quiet: { enabled: false, start: 0, end: 0 }, say: (() => {}) as (what: Saying, higher?: number) => void }));
vi.mock("@/components/helper/page/bimo-voice", () => ({ sing: heard.sing }));
vi.mock("@/hooks/use-notification-settings", () => ({ useNotificationSettings: () => ({ quietHours: heard.quiet }) }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => ({ filters: {}, filteredOrders: [], orderSearch: {} }) }));
vi.mock("@/components/helper/page/bimo-out", () => ({
    letBimoOut: (_parts: unknown, { onSay }: { onSay: typeof heard.say }) => {
        heard.say = onSay;
        return { leaves: () => {}, comes: () => {}, looksFor: () => {}, end: () => {} };
    },
}));

import { useBimoSpeaks } from "@/hooks/use-bimo-speaks";
import { BimoOnPage } from "./bimo-on-page";

function Button() {
    return <button type="button" onClick={useBimoSpeaks().toggle} />;
}
const page = () => render(<QueryClientProvider client={new QueryClient()}><div><BimoOnPage onStays={() => {}} /><Button /></div></QueryClientProvider>);

beforeEach(() => {
    localStorage.clear();
    heard.sing.mockClear();
    heard.quiet = { enabled: false, start: 0, end: 0 };
});
afterEach(cleanup);

describe("Bimo's voice on the page", () => {
    it("is heard until someone mutes him, and again after", () => {
        page();
        heard.say("confirmed", 4);
        expect(heard.sing.mock.calls).toEqual([["confirmed", 4]]);
        fireEvent.click(screen.getByRole("button"));
        heard.say("new");
        expect(heard.sing).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByRole("button"));
        heard.say("new");
        expect(heard.sing).toHaveBeenCalledTimes(2);
    });
    it("keeps the merchant's quiet hours", () => {
        heard.quiet = { enabled: true, start: 0, end: 24 * 60 };
        page();
        heard.say("new");
        expect(heard.sing).not.toHaveBeenCalled();
    });
});
