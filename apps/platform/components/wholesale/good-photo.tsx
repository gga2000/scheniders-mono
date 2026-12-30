import { Package } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { cn } from "@/lib/utils";

/** A product's picture in a rounded box, or a plain parcel when it has none. */
export function GoodPhoto({ src, size, className }: { src: string | null; size: number; className?: string }) {
    const box = cn("shrink-0 rounded-[14px] bg-[#f1ebdf] dark:bg-white/[0.08] object-cover", className);
    if (!src) return <span className={cn(box, "grid place-items-center text-muted-foreground")} style={{ width: size, height: size }}><Package className="size-5" aria-hidden="true" /></span>;
    return <ThumbImg src={src} size={size} alt="" className={box} style={{ width: size, height: size }} />;
}
