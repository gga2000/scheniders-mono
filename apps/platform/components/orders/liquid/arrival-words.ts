// The words that ride on the red of a new order: photo, name, where from, how
// much. Several orders at once share one line: how many, the newest, the sum.

import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { cn, formatCount } from "@/lib/utils";
import { thumbSrc } from "@scheniders/ui/thumb-src";
import type { NewOrder, Teller } from "./new-order";

/** Sizes in pixels, on a pill and on a card of full height. */
const SIZES = {
    pill: { photo: 60, name: 21, line: 14.5, amount: 29, unit: 13, gap: 14 },
    card: { photo: 96, name: 34, line: 20, amount: 62, unit: 24, gap: 26 },
} as const;
const FACE = "var(--font-fermi-digits), var(--font-fermi-display), var(--font-geist-sans), sans-serif";
/** Photos shown when several orders share the line. */
const PHOTOS = 3;

export interface ArrivalWords {
    line: HTMLElement;
    /** The digits of the sum, to count up in place. */
    sum: HTMLElement;
}

export const sumOf = (orders: readonly NewOrder[]): number => orders.reduce((sum, order) => sum + order.total, 0);

export function arrivalWords(orders: readonly NewOrder[], { t, dir }: Teller, size: keyof typeof SIZES, scale = 1): ArrivalWords {
    const px = SIZES[size];
    const newest = orders[orders.length - 1];
    const several = orders.length > 1;
    const text = (className: string, fontSize: number, words: string) => {
        const element = document.createElement("span");
        element.className = className;
        element.style.fontSize = `${fontSize * scale}px`;
        element.textContent = words;
        return element;
    };

    const photos = document.createElement("span");
    photos.className = "flex shrink-0";
    orders.slice(-PHOTOS).forEach((order, i) => photos.append(face(order, px.photo * scale, size === "card", i)));

    const said = document.createElement("span");
    said.className = "flex min-w-0 flex-1 flex-col text-start leading-tight";
    said.append(
        text("truncate font-bold", px.name, several ? t("orders.arrival.count", { count: orders.length }) : newest.name),
        text("truncate opacity-85", px.line, several
            ? t("orders.arrival.newest", { name: newest.name })
            : newest.city ? t("orders.arrival.from", { city: newest.city }) : t("orders.arrival.count", { count: 1 })),
    );

    const sum = text("font-extrabold tabular-nums", px.amount, formatCount(Math.round(sumOf(orders))));
    const amount = document.createElement("span");
    amount.dir = "ltr";
    amount.className = "flex shrink-0 items-baseline gap-1.5 leading-none text-[#ffd29a]";
    amount.append(sum, text("font-medium", px.unit, t("common.iqd")));

    const line = document.createElement("span");
    line.dir = dir;
    line.className = cn("flex h-full w-full items-center text-white", balooArabic.variable, balooDigits.variable);
    line.style.cssText = `font-family:${FACE};gap:${px.gap * scale}px`;
    line.append(photos, said, amount);
    return { line, sum };
}

/** The product's photo; without one, the first letter of the customer's name. */
function face(order: NewOrder, side: number, square: boolean, i: number): HTMLElement {
    const box = document.createElement("span");
    box.className = "grid shrink-0 place-items-center overflow-hidden bg-[#fffdf8] font-bold text-[#d91f36]";
    box.style.cssText = `width:${side}px;height:${side}px;font-size:${side * 0.5}px;border-radius:${square ? side * 0.25 : side / 2}px`;
    if (i > 0) box.style.cssText += `;margin-inline-start:${-side * 0.45}px;box-shadow:0 0 0 3px #d91f36`;
    const letter = Array.from(order.name.trim())[0] ?? "";
    if (!order.photo) {
        box.textContent = letter;
        return box;
    }
    const small = thumbSrc(order.photo, side);
    const image = document.createElement("img");
    image.alt = "";
    image.className = "h-full w-full object-cover";
    image.onerror = () => box.replaceChildren(letter);
    if (small?.srcSet) image.srcset = small.srcSet;
    image.src = small?.src ?? order.photo;
    box.append(image);
    return box;
}

/** The parts of a line come up one after the other. */
export function bringIn(line: HTMLElement): void {
    [...line.children].forEach((part, i) =>
        part.animate(
            [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
            { duration: 340, delay: i * 45, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
        ),
    );
}
