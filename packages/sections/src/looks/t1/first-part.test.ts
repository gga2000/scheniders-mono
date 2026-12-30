// Several looks dress the first part of a page in a way of their own: the bar
// lies on it, the tags hang from the rail. The shop's list page puts a hidden
// heading before that part (V2Page's `lead`), so it is the first of its kind in
// `<main>`, never the first child.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const styles = readdirSync(HERE, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(path.join(HERE, file), "utf8") }));

const naming = (selector: string) => styles.filter(({ text }) => text.includes(selector)).map(({ file }) => file);

describe("the first part of a page", () => {
  it("is found on a page that begins with a hidden heading", () => {
    expect(naming("main>div:first-child")).toEqual([]);
    expect(naming("main>div:first-of-type").length).toBeGreaterThan(3);
  });
});
