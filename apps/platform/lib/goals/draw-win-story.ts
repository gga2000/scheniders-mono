// The story picture of a win: the shop's name, one number it is proud of and the
// shop's address, in three looks that share the curve of the app. Drawn in the
// browser, so nothing is uploaded.

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { MID, STORY_H, STORY_W, storyPen } from "@/lib/draw-story";
import { signSize, signWords } from "./stage-signs";

/** The number over a hill, over the shop's best seller, or over the shop the merchant has built. */
export const STORY_LOOKS = ["hill", "photo", "shop"] as const;
export type StoryLook = (typeof STORY_LOOKS)[number];

export interface WinStory {
    shop: string;
    /** Over the drawn shop, which already carries the name on its sign: «صرنا معرض». */
    title: string | null;
    number: string;
    words: string;
    /** Without https://; empty leaves it out. */
    address: string;
    logo: HTMLImageElement | null;
    photo: HTMLImageElement | null;
    stage: { number: number; picture: HTMLImageElement } | null;
    family: string;
}

const { sky, hill, line, mark } = HILL_TONES.red;
const BURGUNDY = "#6a2a35";
const SAND = "#e8cfa6";
const RED_ON_SAND = "#b81a2e";
const RIDGE = 10;
/** Where the shop's drawing stands, and how big. */
const SHOP = { ground: 1440, scale: 2.2 };

/** The looks this story can be drawn in: without a photo, or before the first delivery, there are fewer. */
export const looksOf = ({ photo, stage }: Pick<WinStory, "photo" | "stage">): StoryLook[] =>
    STORY_LOOKS.filter((look) => (look === "photo" ? photo : look === "shop" ? stage : true));

export function drawWinStory(canvas: HTMLCanvasElement, look: StoryLook, story: WinStory): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = STORY_W;
    canvas.height = STORY_H;
    const { write, pill } = storyPen(ctx, story.family);

    if (look === "shop") {
        fill(ctx, SAND);
        shopOnGround(ctx, story);
        write(story.title ?? story.shop, 330, 104, hill);
        write(story.number, 512, 250, RED_ON_SAND);
        write(story.words, 670, 78, hill);
    } else if (look === "photo") {
        fill(ctx, BURGUNDY);
        photoUnderRidge(ctx, story.photo);
        head(ctx, story, write);
        write(story.number, 640, 330, mark);
        write(story.words, 850, 92, line);
    } else {
        fill(ctx, sky);
        hillWithTop(ctx);
        head(ctx, story, write);
        write(story.number, 760, 430, line);
        write(story.words, 1040, 104, line);
    }
    if (story.address) pill(story.address, 1545, 46, line, hill);
}

function fill(ctx: CanvasRenderingContext2D, colour: string): void {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, STORY_W, STORY_H);
}

/** The shop's name, under its logo where it has one. */
function head(ctx: CanvasRenderingContext2D, { shop, logo }: WinStory, write: ReturnType<typeof storyPen>["write"]): void {
    if (!logo) return write(shop, 350, 110, line);
    const [y, r] = [296, 76];
    ctx.save();
    ctx.beginPath();
    ctx.arc(MID, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();
    // Whole inside its circle, whatever its shape.
    const fit = (r * 2) / Math.hypot(logo.naturalWidth, logo.naturalHeight);
    const square = Math.abs(logo.naturalWidth - logo.naturalHeight) < 4 ? (r * 2) / logo.naturalWidth : fit;
    const [w, h] = [logo.naturalWidth * square, logo.naturalHeight * square];
    ctx.drawImage(logo, MID - w / 2, y - h / 2, w, h);
    ctx.restore();
    write(shop, 440, 80, line);
}

/** Paints under a curve, then draws the curve itself in white. */
function underRidge(ctx: CanvasRenderingContext2D, ridge: () => void, paint: () => void): void {
    ctx.save();
    ctx.beginPath();
    ridge();
    ctx.lineTo(STORY_W, STORY_H);
    ctx.lineTo(0, STORY_H);
    ctx.closePath();
    ctx.clip();
    paint();
    ctx.restore();
    ctx.beginPath();
    ridge();
    ctx.strokeStyle = line;
    ctx.lineWidth = RIDGE;
    ctx.stroke();
}

function hillWithTop(ctx: CanvasRenderingContext2D): void {
    const top = 1250;
    underRidge(
        ctx,
        () => {
            ctx.moveTo(0, 1490);
            ctx.bezierCurveTo(230, 1490, 270, top, MID, top);
            ctx.bezierCurveTo(800, top, 830, 1430, STORY_W, 1410);
        },
        () => fill(ctx, hill),
    );
    ctx.beginPath();
    ctx.arc(MID, top, 28, 0, Math.PI * 2);
    ctx.fillStyle = mark;
    ctx.fill();
    ctx.strokeStyle = hill;
    ctx.lineWidth = RIDGE;
    ctx.stroke();
}

function photoUnderRidge(ctx: CanvasRenderingContext2D, photo: HTMLImageElement | null): void {
    if (!photo) return;
    const top = 975;
    underRidge(
        ctx,
        () => {
            ctx.moveTo(0, 1120);
            ctx.bezierCurveTo(270, 1120, 330, top, 600, top);
            ctx.bezierCurveTo(830, top, 880, 1080, STORY_W, 1060);
        },
        () => {
            const [w, h] = [STORY_W, STORY_H - top];
            const scale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
            const [dw, dh] = [photo.naturalWidth * scale, photo.naturalHeight * scale];
            ctx.drawImage(photo, (w - dw) / 2, top + (h - dh) / 2, dw, dh);
        },
    );
}

/** The stage's shop with the merchant's name on its sign, on the ground it has earned. */
function shopOnGround(ctx: CanvasRenderingContext2D, { shop, stage, family }: WinStory): void {
    const { ground, scale } = SHOP;
    if (stage) {
        const [left, top] = [MID - 130 * scale, ground - 280 * scale];
        ctx.drawImage(stage.picture, left - 50 * scale, top - 34 * scale, 360 * scale, 314 * scale);
        const words = signWords(shop);
        const { x, y, ink, size } = signSize(stage.number, words);
        ctx.direction = /\p{Script=Arabic}/u.test(words) ? "rtl" : "ltr";
        ctx.font = `700 ${size * scale}px ${family}`;
        ctx.fillStyle = ink;
        ctx.fillText(words, left + x * scale, top + y * scale);
    }
    underRidge(
        ctx,
        () => {
            ctx.moveTo(0, ground);
            ctx.lineTo(860, ground);
            ctx.bezierCurveTo(960, ground, 960, ground + 46, STORY_W, ground + 46);
        },
        () => fill(ctx, hill),
    );
}
