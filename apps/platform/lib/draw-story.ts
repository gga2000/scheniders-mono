// Pictures for an Instagram or TikTok story, drawn in the browser, so nothing is
// uploaded. `drawStory`: the shop's name, one product with its price, and the
// shop's address, on Fermi's red sky and dark hill. The shop's wins have their
// own (lib/goals/draw-win-story.ts), written with the same pen.

import { HILL_TONES } from "@scheniders/ui/hill-chart";

export const STORY_W = 1080;
export const STORY_H = 1920;

const LOOK = HILL_TONES.red;
export const MID = STORY_W / 2;
/** The apps cover about 250 px at the top and 340 at the bottom: everything that matters sits between. */
const PHOTO = { size: 740, top: 450, radius: 64, frame: 14 };

export interface StoryPicture {
    shop: string;
    /** The product's name and price in words; an empty name leaves its line out. */
    product: string;
    price: string;
    /** Without https://. */
    address: string;
    /** Null when the shop has no photo that can be read. */
    photo: HTMLImageElement | null;
    family: string;
}

/** Loads a photo so that a canvas may be saved with it; null when its host does not allow that. */
export function loadStoryPhoto(url: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = url;
    });
}

/** Writes in the middle of the picture, and makes long words smaller instead of cutting them. */
export function storyPen(ctx: CanvasRenderingContext2D, family: string) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const write = (text: string, y: number, size: number, color: string, width = STORY_W * 0.84): void => {
        ctx.direction = /\p{Script=Arabic}/u.test(text) ? "rtl" : "ltr";
        ctx.font = `800 ${size}px ${family}`;
        const fits = Math.min(1, width / Math.max(ctx.measureText(text).width, 1));
        ctx.font = `800 ${Math.floor(size * fits)}px ${family}`;
        ctx.fillStyle = color;
        ctx.fillText(text, MID, y);
    };
    const pill = (text: string, y: number, size: number, fill: string, color: string): void => {
        ctx.direction = /\p{Script=Arabic}/u.test(text) ? "rtl" : "ltr";
        ctx.font = `800 ${size}px ${family}`;
        const w = Math.min(ctx.measureText(text).width + size * 1.8, STORY_W * 0.9);
        const h = size * 2.1;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(MID - w / 2, y - h / 2, w, h, h / 2);
        ctx.fill();
        write(text, y, size, color, w - size * 1.2);
    };
    return { write, pill };
}

export function drawStory(canvas: HTMLCanvasElement, { shop, product, price, address, photo, family }: StoryPicture): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = STORY_W;
    canvas.height = STORY_H;
    ground(ctx);
    const { write, pill } = storyPen(ctx, family);

    if (!photo) {
        write(shop, 760, 190, LOOK.line);
        pill(address, 1480, 46, LOOK.line, LOOK.hill);
        return;
    }
    write(shop, 345, 130, LOOK.line);
    frame(ctx, photo);
    pill(price, PHOTO.top + PHOTO.size, 62, LOOK.mark, LOOK.hill);
    if (product) write(product, 1345, 64, LOOK.line);
    pill(address, 1490, 46, LOOK.line, LOOK.hill);
}

function ground(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = LOOK.sky;
    ctx.fillRect(0, 0, STORY_W, STORY_H);
    const ridge = (): void => {
        ctx.beginPath();
        ctx.moveTo(0, 1240);
        ctx.bezierCurveTo(190, 1240, 260, 960, 500, 960);
        ctx.bezierCurveTo(760, 960, 820, 1340, STORY_W, 1190);
    };
    ridge();
    ctx.lineTo(STORY_W, STORY_H);
    ctx.lineTo(0, STORY_H);
    ctx.closePath();
    ctx.fillStyle = LOOK.hill;
    ctx.fill();
    ridge();
    ctx.strokeStyle = LOOK.line;
    ctx.lineWidth = 10;
    ctx.stroke();
}

/** The photo, cropped square to its middle, in a white frame. */
function frame(ctx: CanvasRenderingContext2D, photo: HTMLImageElement): void {
    const { size, top, radius, frame: border } = PHOTO;
    const left = MID - size / 2;
    ctx.fillStyle = LOOK.line;
    ctx.beginPath();
    ctx.roundRect(left - border, top - border, size + border * 2, size + border * 2, radius + border);
    ctx.fill();
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, size, size, radius);
    ctx.clip();
    ctx.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2, side, side, left, top, size, size);
    ctx.restore();
}
