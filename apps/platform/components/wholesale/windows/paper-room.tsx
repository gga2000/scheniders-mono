import type { ReactNode } from "react";

/** A paper on its table, and beside it what can be done with it. */
export function PaperRoom({ paper, children }: { paper: ReactNode; children: ReactNode }) {
    return (
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
            <div className="grid justify-items-center overflow-x-auto rounded-[22px] bg-[#eadfca] p-6 max-md:-mx-4 max-md:rounded-none max-md:p-4 dark:bg-white/[0.07]">{paper}</div>
            <div className="grid gap-2.5">{children}</div>
        </div>
    );
}
