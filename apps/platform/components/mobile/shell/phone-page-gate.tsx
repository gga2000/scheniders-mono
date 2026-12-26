"use client";

import { useState, type ReactNode } from "react";
import { computerOnlyPage } from "@/lib/phone-app";
import { ComputerOnlyScreen } from "./computer-only-screen";

/**
 * On a phone, a computer tool opens as the "lives on the computer" screen until
 * the merchant asks for it here. The choice lasts while the app stays open, per
 * page; the computer view never reaches this component's screen.
 */
export function PhonePageGate({ pathname, isPhone, children }: { pathname: string; isPhone: boolean; children: ReactNode }) {
    const [opened, setOpened] = useState<readonly string[]>([]);
    const page = isPhone ? computerOnlyPage(pathname) : null;
    if (!page || opened.includes(page.path)) return <>{children}</>;
    return <ComputerOnlyScreen nameKey={page.nameKey} onOpenAnyway={() => setOpened((paths) => [...paths, page.path])} />;
}
