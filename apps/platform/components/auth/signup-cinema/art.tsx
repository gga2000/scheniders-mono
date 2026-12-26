import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const NOTHING = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/**
 * A photo or a line of drawn letters of the scenes (public/onboarding/signup).
 * The server cannot tell a phone from a computer, so the page it sends carries
 * the first scene to both: only a window wide enough to show it fetches it.
 */
export function Art({ file, className, style }: { file: string; className?: string; style?: CSSProperties }) {
    return (
        <picture className="contents">
            <source media="(min-width: 1024px)" srcSet={`/onboarding/signup/${file}`} />
            <img src={NOTHING} alt="" aria-hidden="true" draggable={false} decoding="sync" className={cn("absolute max-w-none", className)} style={style} />
        </picture>
    );
}
