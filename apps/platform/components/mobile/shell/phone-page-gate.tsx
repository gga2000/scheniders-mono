"use client";

import { useState, type ReactNode } from "react";
import { useTextDir } from "@/hooks/use-language";
import { computerOnlyPage, isComputerPage } from "@/lib/phone-app";
import { COMPUTER_FIELDS } from "./computer-fields";
import { ComputerOnlyScreen } from "./computer-only-screen";

/**
 * On a phone, a computer tool opens as the "lives on the computer" screen until
 * the merchant asks for it here. The choice lasts while the app stays open, per
 * page; the computer view never reaches this component's screen. A computer
 * page that opens as it is reads from the phone's own side, like every page of
 * the phone app; around it stands one box on both, so the page is not started
 * again when the window turns out to be a phone's.
 */
export function PhonePageGate({ pathname, isPhone, children }: { pathname: string; isPhone: boolean; children: ReactNode }) {
    const [opened, setOpened] = useState<readonly string[]>([]);
    const dir = useTextDir();
    if (isComputerPage(pathname)) {
        return <div dir={isPhone ? dir : undefined} className={isPhone ? COMPUTER_FIELDS : "contents"}>{children}</div>;
    }
    const page = isPhone ? computerOnlyPage(pathname) : null;
    if (!page || opened.includes(page.path)) return <>{children}</>;
    return <ComputerOnlyScreen nameKey={page.nameKey} onOpenAnyway={() => setOpened((paths) => [...paths, page.path])} />;
}
