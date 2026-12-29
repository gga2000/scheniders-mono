import Image from "next/image";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn } from "@/lib/utils";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import type { Device } from "./stage-places";

/** The front page of a look's shop, as a picture that fills the device. */
export function LookPoster({ look, device }: { look: WallLook; device: Device }) {
    return device === "phone" ? (
        <Image src={look.long_picture} alt="" width={560} height={942} unoptimized loading="eager" className="block h-auto w-full" />
    ) : (
        <Image src={look.wide_picture} alt="" width={960} height={600} unoptimized loading="eager" className="block h-full w-full object-cover object-top" />
    );
}

/** A page there is no picture of: the shop's name until it comes, and what is
 *  being done meanwhile. */
export function ShopNamePoster({ name, note }: { name: string; note?: string }) {
    return (
        <div className="grid h-full place-content-center gap-3 bg-[#fdf8f0] px-8 text-center text-[#1d1715]">
            <span dir="auto" className={cn(FERMI_DISPLAY, "text-4xl font-bold leading-tight")}>{name}</span>
            {note && <span dir="auto" className="text-lg text-[#6d625a]">{note}</span>}
        </div>
    );
}
