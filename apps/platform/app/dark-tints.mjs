import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

/*
 * Dark mode for the coloured palette (red to rose).
 *
 * `bg-rose-100 text-rose-700` is drawn for a white page. In dark mode it stayed a
 * bright pink sticker with invisible icons unless every place remembered its own
 * `dark:` pair, and hundreds did not. Here the light steps used as fills and lines,
 * and the deep steps used as text, get their dark value once:
 *
 *   wash   bg-*-50 to 200, border- and ring-*-100 to 300: the hue, thin, over what is behind it
 *   ink    text-*-500 to 950: the hue's own light steps, 4.5:1 or more on a dark card
 *
 * Light mode reads the palette untouched, and a `dark:` class still wins. Greys are
 * left out: white cards that stay white in dark mode need their dark text.
 */

const HUES = ["red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
/** These are too deep at 500 to read on a dark card. */
const DEEP = new Set(["red", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"]);

/** How much of the hue's 500 each light step keeps. */
const WASH = { 50: 10, 100: 16, 200: 28, 300: 42 };

const halfway = (a, b) => {
    const [from, to] = [a, b].map((color) => color.match(/[\d.]+/g).map(Number));
    const [l, c, h] = from.map((n, i) => ((n + to[i]) / 2).toFixed(3));
    return `oklch(${l}% ${c} ${h})`;
};

/** The dark values, by the step they answer: `wash["rose-100"]`, `ink["rose-700"]` (800 serves 900 and 950 too). */
export const wash = {};
export const ink = {};
/** Ink on a fill that is as bright in dark mode as in light: deep again. */
export const inkOnVivid = {};
for (const hue of HUES) {
    const step = colors[hue];
    for (const [light, percent] of Object.entries(WASH)) wash[`${hue}-${light}`] = step[500].replace(")", ` / ${percent}%)`);
    if (DEEP.has(hue)) ink[`${hue}-500`] = step[400];
    ink[`${hue}-600`] = DEEP.has(hue) ? halfway(step[400], step[300]) : step[400];
    ink[`${hue}-700`] = step[300];
    ink[`${hue}-800`] = step[200];
}
for (const name of Object.keys(ink)) inkOnVivid[name] = colors[name.split("-")[0]][900];
/** `dark:text-*-950` is written by hand for a fill that is bright in dark mode: it keeps the palette's own colour. */
const deepOnPurpose = Object.fromEntries(HUES.map((hue) => [`${hue}-800`, "initial"]));

const pastel = (name) => [`bg-[var(--pastel-${name})]`, `bg-(--pastel-${name})`];
const PASTELS = ["yellow", "pink", "green", "mint", "purple", "blue"];
const MIDDLE = HUES.flatMap((hue) => [300, 400, 500].map((step) => `bg-${hue}-${step}`));
/** The fills that are as bright in dark mode as in light. */
const VIVID = [...PASTELS.flatMap(pastel), ...MIDDLE];
const anyOf = (classes) => `:is(${classes.map((name) => `[class~="${name}"]`).join(",")})`;
const hovered = (classes) => `.dark ${anyOf(classes.map((name) => `hover:${name}`))}:hover`;

const variables = (kind, values) => Object.fromEntries(Object.entries(values).map(([name, value]) => [`--dark-${kind}-${name}`, value]));
/** `light` on paper that is a picture for the customer: in there the palette is as printed again. */
const paper = Object.fromEntries(Object.keys({ ...variables("wash", wash), ...variables("ink", ink) }).map((name) => [name, "initial"]));
/** What the classes of these steps read: the dark value where one is set, else the palette's own colour. */
const reads = (kind, steps) => Object.fromEntries(HUES.flatMap((hue) => steps.map(([step, dark = step]) => [`${hue}-${step}`, `var(--dark-${kind}-${hue}-${dark}, var(--color-${hue}-${step}))`])));
const line = reads("wash", [[100], [200], [300]]);

export default plugin(
    ({ addBase }) => {
        addBase({
            ".dark": { ...variables("wash", wash), ...variables("ink", ink) },
            ".dark .light": paper,
            [`.dark ${anyOf(VIVID)}:not([class*="dark:bg-"]), ${hovered(MIDDLE)}`]: variables("ink", inkOnVivid),
            // Turning pastel under the mouse: the pale wash of it (dark.css), for the words are white or light ink.
            ...Object.fromEntries(PASTELS.map((name) => [hovered(pastel(name)), { [`--pastel-${name}`]: `var(--pastel-${name}-light)`, ...variables("ink", ink) }])),
            [hovered(PASTELS.flatMap((name) => pastel(`${name}-light`)))]: variables("ink", ink),
            [`.dark ${anyOf(HUES.map((hue) => `dark:text-${hue}-950`))}`]: variables("ink", deepOnPurpose),
        });
    },
    {
        theme: {
            extend: {
                backgroundColor: reads("wash", [[50], [100], [200]]),
                borderColor: line,
                ringColor: line,
                textColor: reads("ink", [[500], [600], [700], [800], [900, 800], [950, 800]]),
            },
        },
    },
);
