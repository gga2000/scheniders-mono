import { cn } from "@/lib/utils";
import { DISPLAY } from "./look";

/** A shop's name is only its name, big and plain (Ali, 27 Dec). Room above it so the hamza is whole. */
export function ShopName({ name, className }: { name: string; className?: string }) {
    return <bdi title={name} className={cn("-mt-[0.26em] block max-w-full truncate px-[0.06em] text-left pt-[0.26em] text-lg font-bold leading-[1.3]", DISPLAY, className)}>{name}</bdi>;
}
