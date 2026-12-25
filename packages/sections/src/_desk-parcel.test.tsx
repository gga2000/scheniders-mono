// @vitest-environment jsdom
// The packing desk's parcel (helpers/desk-parcel): the thank-you page's box, held
// open until it is told to shut.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { DeskParcel } from "./helpers/desk-parcel";
import { Parcel } from "./helpers/parcel";

const css = (file: string) => readFileSync(join(__dirname, "helpers", file), "utf8").split("const CSS = `")[1];
const box = (root: HTMLElement) => root.querySelector("[data-parcel]")!;

afterEach(cleanup);

describe("desk parcel", () => {
  it("is the same box, with what is put in it in place of the packing paper", () => {
    const { container, rerender } = render(<DeskParcel orderNumber="4261225001" shut={false}><b>piece</b></DeskParcel>);
    expect(box(container).getAttribute("data-parcel")).toBe("open");
    expect(box(container).querySelector(".bk-parcel-box b")).not.toBeNull();
    expect(container.querySelector(".p-paper")).toBeNull();
    rerender(<DeskParcel orderNumber="4261225001" shut><b>piece</b></DeskParcel>);
    expect(box(container).getAttribute("data-parcel")).toBe("shut");
    expect(box(container).querySelector(".bk-parcel-box b")).not.toBeNull();
  });

  it("holds every part that the closing moves", () => {
    const moving = [...css("parcel.tsx").matchAll(/^\.(p-[a-z]+)[^{\n]*\{[^}\n]*animation/gm)].map((match) => match[1]);
    const held = css("desk-parcel.tsx");
    expect(new Set(moving)).toEqual(new Set(["p-flap", "p-paper", "p-tape", "p-roll", "p-label"]));
    for (const part of moving.filter((name) => name !== "p-paper")) expect(held).toContain(`.${part}`);
  });

  it("leaves the thank-you page's own parcel as it was", () => {
    const { container } = render(<Parcel orderNumber="SH-0001" />);
    expect(box(container).getAttribute("data-parcel")).toBe("");
    expect(container.querySelectorAll(".p-paper")).toHaveLength(2);
  });
});
