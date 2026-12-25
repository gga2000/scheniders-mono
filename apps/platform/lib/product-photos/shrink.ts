/**
 * Photos are made ready on the phone: turned the right way up, no side longer
 * than the store shows, saved as JPEG. A 4 MB camera photo leaves as about
 * 300 KB, which is what a weak line can carry.
 */

export const LONGEST_SIDE = 1600;
const JPEG_QUALITY = 0.86;

/** The phone could not open this file as a picture. */
export class UnreadablePhotoError extends Error {
    constructor() {
        super("the file is not a picture this browser can open");
        this.name = "UnreadablePhotoError";
    }
}

export interface Size {
    width: number;
    height: number;
}

/** `size` made smaller, never larger, so its longest side fits. */
export function fitInside({ width, height }: Size, longest: number): Size {
    const scale = Math.min(1, longest / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * The part of a camera picture inside the square frame. The picture fills its
 * box (`object-fit: cover`), so part of it hangs outside; the frame is the
 * largest square in the middle of the box. The photo is what the person saw.
 */
export function framedSquare(picture: Size, box: Size): { x: number; y: number; side: number } {
    if (Math.min(picture.width, picture.height, box.width, box.height) <= 0) return { x: 0, y: 0, side: 0 };
    const scale = Math.max(box.width / picture.width, box.height / picture.height);
    const side = Math.min(Math.round(Math.min(box.width, box.height) / scale), picture.width, picture.height);
    return { x: Math.round((picture.width - side) / 2), y: Math.round((picture.height - side) / 2), side };
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new UnreadablePhotoError())), "image/jpeg", JPEG_QUALITY);
    });
}

function canvasOf({ width, height }: Size): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext("2d");
    if (!pen) throw new UnreadablePhotoError();
    // A cut-out picture has no background of its own: JPEG would make it black.
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, width, height);
    return { canvas, pen };
}

/** The whole picture of a file from the gallery, or from the phone's own camera. */
export async function photoFromFile(file: Blob): Promise<Blob> {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
        throw new UnreadablePhotoError();
    });
    try {
        const size = fitInside(picture, LONGEST_SIDE);
        const { canvas, pen } = canvasOf(size);
        pen.drawImage(picture, 0, 0, size.width, size.height);
        return await toJpeg(canvas);
    } finally {
        picture.close();
    }
}

/** What the square frame shows at this moment. */
export function photoFromCamera(video: HTMLVideoElement): Promise<Blob> {
    const { x, y, side } = framedSquare({ width: video.videoWidth, height: video.videoHeight }, { width: video.clientWidth, height: video.clientHeight });
    if (side === 0) return Promise.reject(new UnreadablePhotoError());
    const out = Math.min(side, LONGEST_SIDE);
    const { canvas, pen } = canvasOf({ width: out, height: out });
    pen.drawImage(video, x, y, side, side, 0, 0, out, out);
    return toJpeg(canvas);
}
