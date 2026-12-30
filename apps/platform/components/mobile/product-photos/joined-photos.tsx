import { Plus } from "lucide-react";
import { Fragment } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { cn } from "@/lib/utils";
import { LightSweep } from "./light-sweep";

interface JoinedPhotosProps {
    photos: readonly string[];
    /** Their picture is being made. */
    making?: boolean;
    large?: boolean;
}

/** An offer's products side by side with a plus between them. */
export function JoinedPhotos({ photos, making = false, large = false }: JoinedPhotosProps) {
    return (
        <div className="flex items-center justify-center">
            {photos.map((photo, i) => (
                <Fragment key={photo}>
                    {i > 0 && (
                        <span aria-hidden className={cn("z-[1] grid shrink-0 place-items-center rounded-full bg-[#1d1715] text-white ring-[3px] ring-[var(--background)]", large ? "-mx-4 h-11 w-11" : "-mx-2 h-8 w-8")}>
                            <Plus className={large ? "h-5 w-5" : "h-4 w-4"} strokeWidth={3} />
                        </span>
                    )}
                    <span className={cn("relative block min-w-0 overflow-hidden bg-foreground/8", large ? "aspect-square flex-1 rounded-[28px]" : "h-20 w-20 rounded-[20px]")}>
                        <ThumbImg src={photo} size={large ? 320 : 80} alt="" className="h-full w-full animate-pop-in object-cover" />
                        {making && <LightSweep />}
                    </span>
                </Fragment>
            ))}
        </div>
    );
}
