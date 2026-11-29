import { describe, expect, it } from "vitest";
import { storyProgress, storyStep } from "./scroll_story.steps";

describe("storyProgress", () => {
  it("is 0 before the section reaches the top", () => {
    expect(storyProgress(200, 2400, 800)).toBe(0);
    expect(storyProgress(0, 2400, 800)).toBe(0);
  });

  it("grows with the distance scrolled past the top", () => {
    expect(storyProgress(-800, 2400, 800)).toBe(0.5);
  });

  it("is 1 once the stage has travelled all the way", () => {
    expect(storyProgress(-1600, 2400, 800)).toBe(1);
    expect(storyProgress(-5000, 2400, 800)).toBe(1);
  });

  it("is 0 when the section is no taller than the screen", () => {
    expect(storyProgress(-100, 800, 800)).toBe(0);
    expect(storyProgress(-100, 600, 800)).toBe(0);
  });
});

describe("storyStep", () => {
  it("starts on the first step", () => {
    expect(storyStep(0, 3)).toBe(0);
    expect(storyStep(Number.NaN, 3)).toBe(0);
  });

  it("gives each step an equal slice", () => {
    expect(storyStep(0.32, 3)).toBe(0);
    expect(storyStep(0.34, 3)).toBe(1);
    expect(storyStep(0.67, 3)).toBe(2);
  });

  it("keeps the last step to the end", () => {
    expect(storyStep(1, 3)).toBe(2);
    expect(storyStep(1, 4)).toBe(3);
  });

  it("has one step when there is one", () => {
    expect(storyStep(0.9, 1)).toBe(0);
  });
});
