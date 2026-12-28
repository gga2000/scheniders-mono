// @vitest-environment jsdom
// The covers of the turning phone: which files they bring, and when.

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SAMPLE_SIZES, WornCover } from "./worn_cover";

const cover = (when: { first?: boolean; shown?: boolean; pageLoaded?: boolean }) => <WornCover image="/shop/cover.png" first={false} shown={false} pageLoaded={false} {...when} />;
const FILE = "http://shop.test/_next/image?url=%2Fshop%2Fcover.png&w=640&q=75";

/** The browser has brought the cover's own photo, in the size that fits this screen. */
const arrive = (drawn: HTMLElement, decode = () => Promise.resolve()) =>
  act(async () => {
    const photo = [...drawn.querySelectorAll("img")].at(-1) as HTMLImageElement;
    Object.defineProperties(photo, { currentSrc: { value: FILE }, decode: { value: decode } });
    photo.dispatchEvent(new Event("load"));
  });
const sizes = (drawn: HTMLElement) => [...drawn.querySelectorAll("img")].map((photo) => photo.sizes);
const light = (drawn: HTMLElement) => drawn.querySelector<HTMLElement>(".spin-shine")?.style.maskImage;

afterEach(cleanup);

describe("a cover on the phone", () => {
  it("cuts its light with the file its photo came in, not with the one the shop uploaded", async () => {
    const { container } = render(cover({ first: true, shown: true }));
    expect(sizes(container)).toHaveLength(1);
    expect(light(container)).toBeUndefined();
    await arrive(container);
    expect(light(container)).toBe(`url("${FILE}")`);
  });

  it("shows the small photo of its sample until its own can be drawn", async () => {
    const { container, rerender } = render(cover({}));
    expect(sizes(container)).toEqual([SAMPLE_SIZES]);
    rerender(cover({ pageLoaded: true }));
    expect(sizes(container)).toHaveLength(2);
    await arrive(container);
    expect(sizes(container)).toHaveLength(1);
    expect(sizes(container)).not.toContain(SAMPLE_SIZES);
  });

  it("brings its own photo at once when it is put on, and keeps it when it is taken off", () => {
    const { container, rerender } = render(cover({}));
    rerender(cover({ shown: true }));
    expect(sizes(container)).toHaveLength(2);
    rerender(cover({}));
    expect(sizes(container)).toHaveLength(2);
  });

  it("stays with the small one when its own can't be drawn", async () => {
    const { container } = render(cover({ shown: true }));
    await arrive(container, () => Promise.reject(new Error("broken photo")));
    expect(sizes(container)).toContain(SAMPLE_SIZES);
    expect(light(container)).toBeUndefined();
  });
});
