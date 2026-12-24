// A photo box of the t2 looks. `cut` sits a product shot on the tile's own
// colour (a white background melts into it); `fill` covers the box.

import Image from "next/image";
import { isOptimizableImageHost } from "../../helpers/image";
import { cn } from "../../helpers/utils";

export function Pic({
  src,
  alt,
  sizes,
  mode = "cut",
  priority = false,
  className,
}: {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  mode?: "cut" | "fill";
  priority?: boolean;
  className?: string;
}) {
  if (!src) return null;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      priority={priority}
      sizes={sizes}
      unoptimized={!isOptimizableImageHost(src)}
      className={cn(mode === "cut" ? "object-contain mix-blend-multiply" : "object-cover", className)}
    />
  );
}
