// @vitest-environment jsdom
// The shop's name at the foot is sized by its longest word. Counting letters
// only guesses at that; the browser knows.

import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nameWidth } from "../../helpers/name-width";
import { FootName } from "./foot-name";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A browser whose face sets every letter this many ems wide. */
function faceOf(ems: number) {
  const face = { ems };
  const pen = { font: "", measureText: (text: string) => ({ width: text.length * face.ems * 100 }) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(pen as unknown as RenderingContext);
  const fonts = new EventTarget();
  Object.defineProperty(document, "fonts", { value: fonts, configurable: true });
  return { arrives: (next: number) => act(() => { face.ems = next; fonts.dispatchEvent(new Event("loadingdone")); }) };
}

function show(name: string) {
  const root = createRoot(document.body.appendChild(document.createElement("footer")));
  act(() => root.render(<FootName name={name} />));
  return () => Number(document.querySelector("h2")?.style.getPropertyValue("--word"));
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the shop's name at the foot", () => {
  it("is drawn by its letters before any script runs", () => {
    expect(renderToStaticMarkup(<FootName name="بيت القطط" />)).toContain(`--word:${nameWidth("القطط")}`);
  });

  it("takes the width its longest word really has, and again when its face arrives", () => {
    const face = faceOf(0.5);
    const word = show("بيت القطط");
    expect(word()).toBe(2.5);
    face.arrives(0.7);
    expect(word()).toBe(3.5);
  });
});
