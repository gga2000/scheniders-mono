"use client";

import Image from "next/image";
import { isOptimizableImage } from "@scheniders/ui/optimizable-image";
import { GRID_PHOTO } from "@/lib/products/grid-photo";
import { cn } from "@/lib/utils";

interface ProductThumbProps {
    src: string;
    alt: string;
    /** CSS width the image renders at, e.g. "56px" or "(min-width: 1024px) 25vw, 50vw". */
    sizes: string;
    className?: string;
    priority?: boolean;
    /** The picture cannot be had. */
    onError?: () => void;
}

/**
 * A product image sized for where it is shown. Uploads are stored at their
 * original size (avg ~480 KB, up to 2.5 MB); rendered through next/image they
 * arrive as a resized AVIF/WebP for the slot instead. Fills its parent, which
 * must be `relative` with a fixed size or aspect ratio.
 */
export function ProductThumb({ src, alt, sizes, className, priority, onError }: ProductThumbProps) {
    return (
        <Image
            src={src}
            alt={alt}
            fill
            sizes={sizes}
            quality={GRID_PHOTO.quality}
            priority={priority}
            unoptimized={!isOptimizableImage(src)}
            onError={onError}
            className={cn("object-cover", className)}
        />
    );
}
