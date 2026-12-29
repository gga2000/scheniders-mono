"use client";

import { useAuth } from "@/hooks/use-auth";
import { canAccessRoute } from "@/lib/route-permissions";

/**
 * Whether the signed-in member may open an address, for what offers it (the
 * phone's tabs and tiles). Until their role is known everything is offered, so
 * nothing pops in under the thumb: a page that is closed to them says so itself.
 */
export function useMayOpen(): (href: string) => boolean {
    const { role, permissions } = useAuth();
    return (href) => role === null || canAccessRoute(href, role, permissions);
}
