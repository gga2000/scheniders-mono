import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LEFT = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
/** Which of the first six digits use the mirrored pattern; this is how the 13th digit is written. */
const MIRRORED = ["000000", "001011", "001101", "001110", "010011", "011001", "011100", "010101", "010110", "011010"];
const flip = (bits: string) => bits.replace(/[01]/g, (bit) => (bit === "0" ? "1" : "0"));

/** The black (1) and white (0) bars of an EAN-13 barcode. */
function bars(code: string): string {
    const digits = [...code].map(Number);
    const left = digits.slice(1, 7).map((digit, i) => (MIRRORED[digits[0]][i] === "1" ? [...flip(LEFT[digit])].reverse().join("") : LEFT[digit]));
    return `101${left.join("")}01010${digits.slice(7).map((digit) => flip(LEFT[digit])).join("")}101`;
}

/** Chromium flags for a camera that keeps looking at one barcode (13 digits, the last one its check digit). */
export function cameraLookingAt(code: string): string[] {
    const width = 1280;
    const height = 720;
    const bar = 6;
    const pattern = bars(code);
    const startX = Math.round((width - pattern.length * bar) / 2);
    const light = Buffer.alloc(width * height, 235);
    for (let y = 220; y < 500; y += 1) {
        for (let i = 0; i < pattern.length; i += 1) if (pattern[i] === "1") light.fill(16, y * width + startX + i * bar, y * width + startX + (i + 1) * bar);
    }
    const file = join(mkdtempSync(join(tmpdir(), "fermi-camera-")), "barcode.y4m");
    writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), light, Buffer.alloc((width * height) / 2, 128)]));
    return ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${file}`];
}
