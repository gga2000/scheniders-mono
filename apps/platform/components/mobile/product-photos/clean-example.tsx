import Image from "next/image";
import { BACKGROUND_COLOR, type PhotoBackground } from "@/lib/product-photos/edits";

/** The example bottle on a plain background of the shop's choice. */
export function CleanExample({ background }: { background: PhotoBackground }) {
    return (
        <span style={{ backgroundColor: BACKGROUND_COLOR[background] }} className="relative block aspect-square w-full overflow-hidden transition-colors duration-300">
            <span aria-hidden className="absolute inset-x-[24%] bottom-[11%] h-[7%] rounded-[50%] bg-[#1d1715]/30 blur-md" />
            <Image src="/assets/looks/bottle.webp" alt="" width={234} height={480} unoptimized className="absolute inset-x-0 bottom-[14%] mx-auto h-[70%] w-auto" />
        </span>
    );
}
