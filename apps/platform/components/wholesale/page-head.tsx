import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./look";

/** The name of the page, a line under it, and what can be done from here. */
export function PageHead({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
    return (
        <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className="min-w-0 flex-1 basis-60">
                <h1 className={cn("text-[34px] font-bold leading-tight text-foreground max-md:hidden", DISPLAY)}>{title}</h1>
                <p className="mt-0.5 text-sm font-medium text-muted-foreground">{sub}</p>
            </div>
            {children && <div className="flex flex-wrap gap-2.5 max-md:w-full max-md:*:flex-1">{children}</div>}
        </header>
    );
}
