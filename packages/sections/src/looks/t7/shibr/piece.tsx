import Image from "next/image";
import { cn } from "../../../helpers/utils";
import type { Part } from "./bear";

/** One part of the bear, where it lies. */
export function Piece({ part, className, sizes, priority = false }: { part: Part; className?: string; sizes: string; priority?: boolean }) {
  return <Image src={part.file} alt="" width={part.w} height={part.h} sizes={sizes} priority={priority} draggable={false} className={cn("absolute h-auto max-w-none", className)} style={part.at} />;
}
