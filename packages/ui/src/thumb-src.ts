import { getImageProps } from "next/image";
import { isOptimizableImage } from "./optimizable-image";

/** A wide photo cropped to a square needs more pixels than the square is wide, or it turns soft. */
const CROP_ROOM = 1.5;

/** The addresses of `src` resized for a box `size` CSS px wide; null for a picture that is shown as it is. */
export function thumbSrc(src: string, size: number): { src: string; srcSet: string | undefined } | null {
    if (!isOptimizableImage(src)) return null;
    const side = Math.ceil(size * CROP_ROOM);
    const { props } = getImageProps({ src, alt: "", width: side, height: side });
    return { src: props.src, srcSet: props.srcSet };
}
