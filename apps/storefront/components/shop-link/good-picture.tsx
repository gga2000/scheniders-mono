import Image from "next/image";
import { Package } from "lucide-react";
import { cn } from "@scheniders/shared";
import { isOptimizableImageHost } from "@scheniders/sections/helpers/image";

/** A good's photo, filling the box it stands in. */
export function GoodPicture({ image, sizes, className }: { image: string | null; sizes: string; className?: string }) {
  return (
    <span className={cn("relative grid place-items-center overflow-hidden bg-[#f4efe6] text-[#b9ada0]", className)}>
      {image ? <Image src={image} alt="" fill sizes={sizes} unoptimized={!isOptimizableImageHost(image)} className="object-cover" /> : <Package className="size-1/3" aria-hidden="true" />}
    </span>
  );
}
