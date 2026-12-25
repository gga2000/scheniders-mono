"use client";

// The store opens the editor's preview only for a pass younger than an hour
// (lib/editor-preview-token.ts). An editor left open longer showed
// «Unauthorized» at the next page picked, so the pass is renewed while the
// editor is open, and as soon as a tab that slept is looked at again.

import { useEffect, useState } from "react";
import { authedFetch } from "@/lib/authed-fetch";

const RENEW_AFTER_MS = 40 * 60_000;
const LOOK_EVERY_MS = 60_000;

export function usePreviewToken(tenantId: string, first: string): string {
    const [token, setToken] = useState(first);
    useEffect(() => {
        let mintedAt = Date.now();
        let asking = false;
        const renew = async (): Promise<void> => {
            if (asking || Date.now() - mintedAt < RENEW_AFTER_MS) return;
            asking = true;
            try {
                const res = await authedFetch("/api/store-config-v2/preview-token");
                const body = res.ok ? ((await res.json()) as { data: { tenant_id: string; token: string } }) : null;
                if (body?.data.tenant_id === tenantId) {
                    mintedAt = Date.now();
                    setToken(body.data.token);
                }
            } catch (err) {
                // No connection just now: asked again a minute later.
                console.warn("[store editor] the preview pass was not renewed:", err);
            } finally {
                asking = false;
            }
        };
        const look = (): void => void renew();
        const timer = setInterval(look, LOOK_EVERY_MS);
        document.addEventListener("visibilitychange", look);
        return () => {
            clearInterval(timer);
            document.removeEventListener("visibilitychange", look);
        };
    }, [tenantId]);
    return token;
}
