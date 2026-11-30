import { describe, expect, it } from "vitest";
import { imageKind } from "./image-kind";

const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const bytes = (head: number[], size = 64): Uint8Array => {
  const out = new Uint8Array(Math.max(size, head.length));
  out.set(head);
  return out;
};
const text = (s: string) => new TextEncoder().encode(s);

describe("imageKind", () => {
  it("knows JPEG, PNG, WebP and GIF by their first bytes", () => {
    expect(imageKind(bytes(JPEG))).toEqual({ type: "image/jpeg", ext: "jpg" });
    expect(imageKind(bytes(PNG))).toEqual({ type: "image/png", ext: "png" });
    expect(imageKind(bytes(WEBP))).toEqual({ type: "image/webp", ext: "webp" });
    expect(imageKind(bytes(GIF))).toEqual({ type: "image/gif", ext: "gif" });
  });

  it("knows nothing else, whatever it is called", () => {
    expect(imageKind(text("<!doctype html><html>"))).toBeNull();
    expect(imageKind(text("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(imageKind(text("%PDF-1.7"))).toBeNull();
    // RIFF that is not WebP (a WAV sound).
    expect(imageKind(bytes([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]))).toBeNull();
    // An HEIC photo (ftyp box).
    expect(imageKind(bytes([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]))).toBeNull();
    expect(imageKind(new Uint8Array(0))).toBeNull();
    // A cut-off signature is not the image.
    expect(imageKind(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});
