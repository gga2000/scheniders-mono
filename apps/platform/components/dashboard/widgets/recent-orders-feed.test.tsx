// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { RecentOrderDisplayRow } from "@/lib/analytics/dashboard-metrics-schema";
import { ORDER_STATUS_LABELS, ORDER_STATUSES } from "@/lib/order-status-labels";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }) }));
vi.mock("@/components/ui/financial-value", () => ({ FinancialValue: () => null }));

import { RecentOrdersFeed } from "./recent-orders-feed";

afterEach(cleanup);

describe("RecentOrdersFeed", () => {
    it.each(ORDER_STATUSES)("names %s as the rest of the app does, never by its code", (status) => {
        const order = { id: "o1", customer_name: "سارة", status, price: 1, city: null, created_at: "2026-12-24T10:00:00Z", items: [] } as unknown as RecentOrderDisplayRow;
        render(<RecentOrdersFeed orders={[order]} />);
        expect(screen.getByText(ORDER_STATUS_LABELS.ar[status])).toBeTruthy();
        expect(screen.queryByText(status)).toBeNull();
    });
});
