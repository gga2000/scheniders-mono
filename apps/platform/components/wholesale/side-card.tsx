import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CARD, DISPLAY } from "./look";

/** One of the small cards beside a shop's account. */
export function SideCard({ title, icon: Icon, children }: { title: string; icon: ComponentType<{ className?: string }>; children: ReactNode }) {
    return (
        <section className={cn(CARD, "flex min-w-0 flex-col items-start gap-2.5 px-5 py-[18px]")}>
            <div className="flex w-full items-center justify-between gap-2">
                <h2 className={cn("text-[19px] font-bold text-foreground", DISPLAY)}>{title}</h2>
                <Icon className="size-6 text-[#d91f36]" />
            </div>
            {children}
        </section>
    );
}
