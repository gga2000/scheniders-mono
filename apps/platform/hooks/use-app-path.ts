"use client";

import { usePathname } from "next/navigation";
import { appPath } from "@/lib/phone-route";

/**
 * The page's address, as the merchant sees it. While the server draws a phone
 * page, usePathname() names it by its folder (/phone/orders), and in the
 * browser by its address (/orders). What the server's page draws by its address
 * asks here, so the browser draws the same.
 */
export function useAppPath(): string {
    return appPath(usePathname());
}
