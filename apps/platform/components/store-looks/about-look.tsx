"use client";

import type { ReactNode } from "react";
import { useTextDir } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { LookLine } from "./look-line";
import { LookPanel } from "./look-panel";
import { useSay } from "./use-say";

/** The panel of a look: its name, the kind of shop it was drawn for, and what
 *  it is like, over whatever can be done with it. */
export function AboutLook({ look, suits, act, children }: { look: WallLook; suits: boolean; act: ReactNode; children?: ReactNode }) {
    const say = useSay();
    const dir = useTextDir();
    return (
        <LookPanel title={say(look.name_i18n)} line={<LookLine look={look} suits={suits} />} act={act}>
            <p dir={dir} className="text-left leading-relaxed">{say(look.description_i18n)}</p>
            {children}
        </LookPanel>
    );
}
