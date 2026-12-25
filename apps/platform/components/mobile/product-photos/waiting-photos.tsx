"use client";

import { useEffect } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { photosWaitingKey } from "@/lib/product-photos/waiting-key";

/**
 * Photos taken without internet go up the next time Fermi opens, on whatever
 * page. Draws nothing, and loads the sender only on a phone that holds some.
 */
export function WaitingPhotos() {
    const { user, tenantId, clientReady } = useAuth();
    const userId = user?.id;
    useEffect(() => {
        if (!clientReady || !userId || !tenantId) return;
        const scope = { userId, tenantId };
        if (!window.localStorage.getItem(photosWaitingKey(scope))) return;
        import("@/lib/product-photos/send")
            .then(({ productPhotoQueue }) => productPhotoQueue().open(scope))
            .catch((error: unknown) => console.error("[product-photos] saved photos not sent", error));
    }, [clientReady, userId, tenantId]);
    return null;
}
