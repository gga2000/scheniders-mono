"use client";

import { useEffect, useState } from "react";

/** Copies `text` (a link, a code); `copied` stays true for two seconds, for «انتسخ». */
export function useCopyText(text: string): { copied: boolean; copy: () => void } {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const id = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(id);
    }, [copied]);
    return {
        copied,
        copy: () => {
            void navigator.clipboard.writeText(text).then(() => setCopied(true));
        },
    };
}
