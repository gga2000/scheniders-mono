"use client";

import { useState } from "react";
import type { ComponentPropsWithRef, SyntheticEvent } from "react";
import { getImageProps } from "next/image";

/** This project's own storage. Files of any other project would be resized at our cost. */
const STORAGE_HOST = "sduvpgqwhxragxtxztur.supabase.co";

/**
 * Hosts allowed in each app's next.config `images.remotePatterns`. Anything else
 * (a pasted link on another host, a `blob:` preview) is shown as it is.
 */
export function isOptimizableImage(src: string): boolean {
    try {
        const url = new URL(src);
        if (url.protocol !== "https:") return false;
        if (url.hostname === "images.unsplash.com") return true;
        return url.hostname === STORAGE_HOST && url.pathname.startsWith("/storage/v1/object/public/");
    } catch {
        // A relative or malformed URL is not something the optimizer can fetch.
        return false;
    }
}

/** A wide photo cropped to a square needs more pixels than the square is wide, or it turns soft. */
const CROP_ROOM = 1.5;

export interface ThumbImgProps extends Omit<ComponentPropsWithRef<"img">, "src" | "srcSet" | "sizes" | "width" | "height"> {
    src: string | null | undefined;
    /** The side of the box it is shown in, in CSS px. */
    size: number;
}

/**
 * A plain `<img>` for small pictures (order lines, faces, pickers) that asks for
 * the size it is shown at. Uploads are kept as they came, up to 2048x2048, and a
 * browser holds the whole decoded picture however small the box is: 16 MB of
 * memory for one 48 px thumbnail. If the resized copy cannot be had it falls
 * back to the original, and `onError` runs only when that fails too.
 */
export function ThumbImg({ src, size, alt, onError, ...rest }: ThumbImgProps) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const original = src ?? undefined;
    const resized = original && failedSrc !== original && isOptimizableImage(original)
        ? getImageProps({ src: original, alt: alt ?? "", width: Math.ceil(size * CROP_ROOM), height: Math.ceil(size * CROP_ROOM) }).props
        : null;

    const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
        if (resized && original) {
            setFailedSrc(original);
            return;
        }
        onError?.(event);
    };

    // `srcSet` before `src`: Safari starts loading `src` as soon as it is set.
    // eslint-disable-next-line @next/next/no-img-element -- the resized URL comes from next/image; callers need a bare <img> that keeps their own box and classes
    return <img {...rest} alt={alt} onError={handleError} srcSet={resized?.srcSet} src={resized?.src ?? original} />;
}
