import type { ReactNode } from "react";

/** A large picture with what can be chosen for it: under it on a phone, beside it on a computer, where the picture stays in sight. */
export function StudioFrame({ picture, children }: { picture: ReactNode; children: ReactNode }) {
    return (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] lg:gap-8">
            <div className="mx-auto w-full max-w-xl space-y-3 lg:sticky lg:top-4 lg:max-w-[calc(100dvh-216px)]">{picture}</div>
            <div className="mx-auto w-full min-w-0 max-w-xl space-y-5">{children}</div>
        </div>
    );
}
