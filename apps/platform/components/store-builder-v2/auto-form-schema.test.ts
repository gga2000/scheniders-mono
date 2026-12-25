// `.catch()` wrappers (used for back-compat on section props) must not hide
// the control a field would otherwise get in the builder.

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { inferField, orderTextStack, unwrap } from "./auto-form-schema";

describe("unwrap", () => {
    it("walks through .catch() to the wrapped type", () => {
        const layout = z.enum(["grid", "carousel", "stack"]).optional().catch("grid");
        const inner = unwrap(layout);
        expect((inner.schema._def as { type?: string }).type).toBe("enum");
        expect(inner.optional).toBe(true);
    });

    it("an enum behind .catch() still renders as a select", () => {
        const layout = z.enum(["grid", "carousel", "stack"]).optional().catch("grid");
        expect(inferField(layout).field).toEqual({
            kind: "enum",
            options: ["grid", "carousel", "stack"],
        });
    });

    it("a .catch(undefined) optional string still renders as text", () => {
        expect(inferField(z.string().optional().catch(undefined)).field.kind).toBe("string");
    });
});

describe("inferField — number ranges", () => {
    it("an integer with only a floor has no ceiling (no slider to 9 quadrillion)", () => {
        expect(inferField(z.number().int().min(0)).field).toEqual({
            kind: "number",
            min: 0,
            max: undefined,
            integer: true,
        });
    });

    it("a real range is kept", () => {
        expect(inferField(z.number().int().min(1).max(60)).field).toMatchObject({
            min: 1,
            max: 60,
        });
    });
});

describe("inferField — list limits", () => {
    it("carries how few and how many items a section takes", () => {
        expect(inferField(z.array(z.string()).min(1).max(5)).field).toMatchObject({ kind: "array", min: 1, max: 5 });
        expect(inferField(z.array(z.string()).max(8).optional()).field).toMatchObject({ kind: "array", max: 8 });
    });

    it("a list without a limit has none", () => {
        const { field } = inferField(z.array(z.string()));
        expect(field).not.toHaveProperty("min");
        expect(field).not.toHaveProperty("max");
    });
});

describe("orderTextStack", () => {
    it("moves the eyebrow right before the title", () => {
        expect(orderTextStack(["title", "show_filters", "subheading", "eyebrow"])).toEqual([
            "eyebrow",
            "title",
            "show_filters",
            "subheading",
        ]);
        expect(orderTextStack(["image", "heading", "eyebrow"])).toEqual(["image", "eyebrow", "heading"]);
    });
    it("treats translatable keys like plain ones", () => {
        expect(orderTextStack(["heading_i18n", "show_filters", "eyebrow_i18n"])).toEqual([
            "eyebrow_i18n",
            "heading_i18n",
            "show_filters",
        ]);
        expect(orderTextStack(["heading_i18n", "sub_i18n", "eyebrow_i18n", "cta"])).toEqual([
            "eyebrow_i18n",
            "heading_i18n",
            "sub_i18n",
            "cta",
        ]);
    });
    it("leaves keys alone without an eyebrow or a title", () => {
        expect(orderTextStack(["a", "b"])).toEqual(["a", "b"]);
        expect(orderTextStack(["eyebrow", "b"])).toEqual(["eyebrow", "b"]);
    });
});
