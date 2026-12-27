import Image from "next/image";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { cn } from "@scheniders/sections/helpers/utils";

/** A product's photo at the head of its row, `size` pixels wide; grey while none of it is ordered. */
export function PiecePhoto({ image, size, off }: { image: string | null; size: number; off: boolean }) {
  return (
    <span className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-bk-surface-alt text-bk-ink-faint" style={{ width: size, height: size }}>
      {image ? <Image src={image} alt="" fill sizes={`${size}px`} className={cn("object-cover", off && "opacity-45 grayscale")} /> : <MaterialIcon name="package_2" className="text-2xl" />}
    </span>
  );
}
