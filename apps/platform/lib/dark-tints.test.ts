import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/components/store-builder-v2/brand-kit/color-utils";
import { ink, wash } from "@/app/dark-tints.mjs";
import { PIPELINE_STAGE_REGISTRY } from "@/lib/order-pipeline";

const CARD = "#2a2a2a";
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

/** An `oklch(L% C H / A%)` colour as the hex it paints over `under`. */
function painted(color: string, under = CARD): string {
    const [l, c, h, alpha = 100] = (color.match(/[\d.]+/g) ?? []).map(Number);
    const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
    const [L, M, S] = [[0.3963377774, 0.2158037573], [-0.1055613458, -0.0638541728], [-0.0894841775, -1.291485548]].map(([x, y]) => (l / 100 + x * a + y * b) ** 3);
    const linear = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.7076147010 * S];
    const srgb = linear.map((v) => Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
    const back = channels(under);
    return `#${srgb.map((v, i) => Math.round(((v * alpha) / 100 + back[i] * (1 - alpha / 100)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

describe("dark mode's coloured text", () => {
    it.each(Object.entries(ink))("%s reads on a dark card", (_, color) => {
        expect(contrastRatio(painted(color), CARD)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(Object.entries(ink).filter(([name]) => /-(700|800)$/.test(name)))("%s reads on its own tint", (name, color) => {
        for (const light of [50, 100, 200]) {
            const tint = painted(wash[name.replace(/\d+$/, String(light)) as keyof typeof wash]);
            expect(contrastRatio(painted(color), tint), `on ${light}`).toBeGreaterThanOrEqual(4.5);
        }
    });

    it.each(Object.values(PIPELINE_STAGE_REGISTRY))("white words read on the order strip's $id", ({ deep }) => {
        expect(contrastRatio("#ffffff", deep)).toBeGreaterThanOrEqual(4.5);
    });
});
