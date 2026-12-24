"use client";

import { useEffect, useState } from "react";

interface ObjectUrls {
    /** A local address that shows the file before it is uploaded. */
    create: (file: Blob) => string;
    /** Lets one go, once it is no longer shown. */
    release: (url: string) => void;
}

/**
 * Previews of files picked on this device. The browser keeps the whole file in
 * memory for as long as its address exists, so every address made here is let
 * go when the component closes, whatever the screen forgot.
 */
export function useObjectUrls(): ObjectUrls {
    const [{ held, urls }] = useState(() => {
        const held = new Set<string>();
        const urls: ObjectUrls = {
            create: (file) => {
                const url = URL.createObjectURL(file);
                held.add(url);
                return url;
            },
            release: (url) => {
                if (held.delete(url)) URL.revokeObjectURL(url);
            },
        };
        return { held, urls };
    });
    useEffect(() => () => held.forEach(urls.release), [held, urls]);
    return urls;
}
