"use client";

import { useRef, useSyncExternalStore } from "react";
import { useInView } from "framer-motion";
import { useAuth } from "@/components/auth/auth-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { IraqMap } from "@/components/shared/iraq-map";
import { useGeoFacts } from "@/hooks/use-dashboard-order-facts";
import { useNewestOrders } from "@/hooks/use-newest-orders";
import { periodOrderWindow, type DateRangeKey } from "@/lib/analytics/dashboard-calculations";
import type { GeoFact } from "@/lib/analytics/dashboard-order-facts";
import { LiveMapCard } from "./live-map-card";
import { useMapArrivals } from "./use-map-arrivals";

const onTabChange = (change: () => void) => {
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
};
const tabShown = () => !document.hidden;

/** Home's governorates map: it lights up with the orders that came since it was last looked at. */
export function HomeMap({ range, orders }: { range: DateRangeKey; orders: GeoFact[] }) {
    const { tenantId } = useAuth();
    const { revealed } = useFinancialVisibility();
    const box = useRef<HTMLDivElement>(null);
    // It lies far down the page: read once somebody scrolls towards it, so they are in before the card is.
    const near = useInView(box, { once: true, margin: "2400px" });
    const inView = useInView(box, { amount: 0.45 });
    const looking = useSyncExternalStore(onTabChange, tabShown, tabShown) && inView;

    const facts = useGeoFacts(range);
    const newest = useNewestOrders(near);
    const from = periodOrderWindow(range)?.fromInstant ?? null;
    const book = useMapArrivals({
        tenantId: tenantId ?? "",
        period: range,
        from,
        facts: orders,
        newest: newest.data,
        settled: !facts.isFetching && !newest.isFetching,
        looking,
    });

    return (
        <IraqMap
            orders={book.facts}
            card={({ governorates, unknownCount, open }) => (
                <LiveMapCard
                    ref={box}
                    governorates={governorates}
                    unknownCount={unknownCount}
                    period={range}
                    newest={(book.newest ?? []).filter((order) => from === null || Date.parse(order.created_at) >= from)}
                    known={book.newest !== undefined}
                    arrivals={book.arrivals}
                    onStage={book.moveTo}
                    onArrivalGone={book.forget}
                    showsMoney={revealed}
                    onOpen={open}
                />
            )}
        />
    );
}
