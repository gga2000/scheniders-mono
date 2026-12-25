import { expect, it } from "vitest";
import { colorHex } from "./color-names";

it("knows a colour with or without its hamza, and leaves other names alone", () => {
    expect(colorHex("أحمر")).toBe("#dc2626");
    expect(colorHex(" احمر ")).toBe("#dc2626");
    expect(colorHex("Navy")).toBe("#1e2a4a");
    expect(colorHex("لون البحر")).toBeNull();
});
