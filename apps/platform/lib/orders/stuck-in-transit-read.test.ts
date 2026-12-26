import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({}) }));

import { orderKeys } from "@/hooks/use-orders-query";
import { inTransitKey } from "./stuck-in-transit-read";

describe("the parcels on the road", () => {
    it("are kept under the orders lists, so a status change reads them again", () => {
        const lists = orderKeys.lists();
        expect(inTransitKey("t-1").slice(0, lists.length)).toEqual([...lists]);
        expect(inTransitKey("t-1")).toContain("t-1");
    });
});
