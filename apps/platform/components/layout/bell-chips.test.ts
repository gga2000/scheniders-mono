import { describe, expect, it } from "vitest";
import type { NotificationFacets } from "@/hooks/use-notification-center";
import { NOTIFICATION_KINDS } from "@/lib/notification-kinds";
import { bellTabs } from "./bell-chips";

const facets = (over: Partial<Record<string, { total: number; unread: number }>> = {}): NotificationFacets => ({
    kinds: Object.fromEntries(NOTIFICATION_KINDS.map((kind) => [kind, { total: 0, unread: 0, amount: 0, ...over[kind] }])) as NotificationFacets["kinds"],
    actors: [],
});
const count = (tabs: ReturnType<typeof bellTabs>, id: string) => tabs.find((tab) => tab.id === id)?.count;

describe("the bell's buttons", () => {
    it("number what needs someone, new orders and the team; the rest only says it is there", () => {
        const tabs = bellTabs({ picked: "all", facets: facets({ new_orders: { total: 9, unread: 4 }, team: { total: 2, unread: 1 }, changes: { total: 30, unread: 22 } }), needs: 3, seesMoney: true });
        expect(count(tabs, "attention")).toBe(3);
        expect(count(tabs, "new_orders")).toBe(4);
        expect(count(tabs, "team")).toBe(1);
        expect(count(tabs, "changes")).toBe(0);
        expect(count(tabs, "all")).toBe(0);
    });

    it("offer money only to someone who sees money, once there is some, or while it is picked", () => {
        const some = facets({ money: { total: 2, unread: 0 } });
        const shows = (over: Partial<Parameters<typeof bellTabs>[0]>) => count(bellTabs({ picked: "all", facets: some, needs: 0, seesMoney: true, ...over }), "money") !== undefined;
        expect(shows({})).toBe(true);
        expect(shows({ seesMoney: false })).toBe(false);
        expect(shows({ facets: facets() })).toBe(false);
        expect(shows({ facets: undefined })).toBe(false);
        expect(shows({ facets: undefined, picked: "money" })).toBe(true);
    });
});
