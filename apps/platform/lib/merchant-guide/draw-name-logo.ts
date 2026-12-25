import type { BrandColors } from "@scheniders/shared";
import { logoInks, logoLetter, logoLines, NAME_LOGO_SIZE, type NameLogoId } from "./name-logo";

const WEIGHT = 800;
/** Every measure below is on a square this wide; the canvas scales it. */
const SIZE = 640;
const MID = SIZE / 2;

export interface NameLogoStyle {
    colors: Partial<BrandColors> | undefined;
    family: string;
}

/** Draws one of the four logos of a shop name on a canvas `pixels` a side (name-logo.ts). */
export function drawNameLogo(canvas: HTMLCanvasElement, id: NameLogoId, name: string, { colors, family }: NameLogoStyle, pixels: number): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = pixels;
    canvas.height = pixels;
    ctx.scale(pixels / SIZE, pixels / SIZE);
    const { ground, ink, second } = logoInks(colors)[id];
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const letter = logoLetter(name);
    const lines = logoLines(name);

    if (id === "letter") {
        write(ctx, letter, { y: MID, width: 0.62, height: 0.52, color: ink, family });
    } else if (id === "ring") {
        ctx.strokeStyle = second;
        ctx.lineWidth = SIZE * 0.05;
        ctx.beginPath();
        ctx.arc(MID, MID, SIZE * 0.4, 0, Math.PI * 2);
        ctx.stroke();
        write(ctx, letter, { y: MID, width: 0.46, height: 0.38, color: ink, family });
    } else if (id === "name") {
        // Two lines of one size, so the pair reads as one word mark.
        const size = Math.min(...lines.map((line) => fit(ctx, line, lines.length > 1 ? 0.7 : 0.78, 0.26, family)));
        const gap = lines.length > 1 ? SIZE * 0.14 : 0;
        lines.forEach((line, i) => {
            write(ctx, line, { y: MID + (i === 0 ? -gap : gap), size, color: i === 0 ? ink : second, family });
        });
    } else {
        write(ctx, letter, { y: SIZE * 0.39, width: 0.5, height: 0.36, color: ink, family });
        write(ctx, name.trim(), { y: SIZE * 0.75, width: 0.62, height: 0.13, color: second, family });
    }
}

function measure(ctx: CanvasRenderingContext2D, text: string, size: number, family: string): TextMetrics {
    ctx.font = `${WEIGHT} ${size}px ${family}`;
    return ctx.measureText(text);
}

/** The largest type size at which `text` fits, as parts of the square. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, height: number, family: string): number {
    const m = measure(ctx, text, 100, family);
    const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    return 100 * Math.min((SIZE * width) / Math.max(m.width, 1), (SIZE * height) / Math.max(tall, 1));
}

/** Writes `text` with the middle of what is actually drawn on `y`: «ن» and «ل» sit very differently on their line. */
function write(
    ctx: CanvasRenderingContext2D,
    text: string,
    { y, color, family, ...room }: { y: number; color: string; family: string } & ({ size: number } | { width: number; height: number }),
): void {
    if (!text) return;
    ctx.direction = /\p{Script=Arabic}/u.test(text) ? "rtl" : "ltr";
    const m = measure(ctx, text, "size" in room ? room.size : fit(ctx, text, room.width, room.height, family), family);
    const x = MID + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

/** One of the four at full size, as the file the upload takes. */
export function nameLogoFile(id: NameLogoId, name: string, style: NameLogoStyle): Promise<File | null> {
    const canvas = document.createElement("canvas");
    drawNameLogo(canvas, id, name, style, NAME_LOGO_SIZE);
    return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob ? new File([blob], `logo-${id}.png`, { type: "image/png" }) : null), "image/png");
    });
}
