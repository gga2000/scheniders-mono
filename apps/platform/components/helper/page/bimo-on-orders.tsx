"use client";

import dynamic from "next/dynamic";
import { useAuth } from "@/hooks/use-auth";
import { useBimoWalks } from "@/hooks/use-bimo-walks";
import { useHelperStatus } from "@/hooks/use-helper";

/** His body and all he can do, downloaded only where he really walks. */
const BimoOnPage = dynamic(() => import("@/components/helper/page/bimo-on-page").then((m) => m.BimoOnPage), { ssr: false });

/**
 * Bimo out of his button, on the Orders page: he walks on the edges of its
 * cards and answers what happens to the orders. Goes last into the page's
 * positioned box. Renders nothing in a shop that does not have him.
 */
export function BimoOnOrders() {
    const { data } = useHelperStatus();
    const { tenantId } = useAuth();
    const { canWalk, stays, toggle } = useBimoWalks();
    return data?.on && canWalk && !stays ? <BimoOnPage key={tenantId} onStays={toggle} /> : null;
}
