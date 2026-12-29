/** Red, green and blue, each 0 to 1. */
export type Rgb = readonly [number, number, number];

const known = new Map<string, Rgb>();
let dot: CanvasRenderingContext2D | null | undefined;

/** Any CSS colour the browser can paint, `lab()` and `color-mix()` too, as numbers: it paints one dot of it. */
export function rgbOf(colour: string): Rgb {
    const before = known.get(colour);
    if (before) return before;
    dot ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    if (!dot) return [0, 0, 0];
    dot.clearRect(0, 0, 1, 1);
    dot.fillStyle = colour;
    dot.fillRect(0, 0, 1, 1);
    const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
    const rgb: Rgb = [r / 255, g / 255, b / 255];
    known.set(colour, rgb);
    return rgb;
}
