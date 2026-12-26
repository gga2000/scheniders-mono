import Image from "next/image";
import { SET_LOOKS } from "@/lib/product-photos/looks";
import { lookPicture } from "./look-picture";

/** The four photos of a set, on the example bottle. */
export function SetExample() {
    return (
        <span className="grid h-full grid-cols-2 gap-[3px] bg-[var(--background)]">
            {SET_LOOKS.map((look) => (
                <Image key={look} src={lookPicture(look)} alt="" width={160} height={160} unoptimized className="h-full w-full object-cover" />
            ))}
        </span>
    );
}
