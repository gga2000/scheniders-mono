import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nameWidth } from "../../../helpers/name-width";
import { onTwoLines } from "./name-fit";
import { Title } from "./title";
import { titleSize } from "./title-size";

/** The widths a title carries, as the styles read them. */
function widths(text: string): Record<string, number> {
  const style = /style="([^"]*)"/.exec(renderToStaticMarkup(<Title text={text} />))?.[1] ?? "";
  return Object.fromEntries(style.split(";").map((rule) => [rule.split(":")[0], Number(rule.split(":")[1])]));
}

/** `titleSize` worked out in pixels, for a face as wide as its estimate. */
function pixels(text: string, size: number, column: number): number {
  const w = widths(text);
  const formula = titleSize(`${size}`, `${column}`)
    .replace(/var\((--\w+),1\)/g, (_, name: string) => String(w[name]))
    .replaceAll("var(--t4-face,1)", "1")
    .replaceAll("2rem", "32")
    .replace(/\b(min|max)\(/g, "Math.$1(");
  return Number(new Function(`return ${formula}`)());
}

describe("a large title", () => {
  it("carries how wide its words are: all, on two lines, and the longest one", () => {
    const text = "شنو نطبخ اليوم";
    const w = widths(text);
    expect(w["--len"]).toBeCloseTo(nameWidth(text));
    expect(w["--two"]).toBeCloseTo(onTwoLines(text));
    expect(w["--word"]).toBeCloseTo(nameWidth("اليوم"));
    expect(w["--two"]).toBeLessThan(w["--len"] ?? 0);
  });

  it("says when it is a sentence, has Kurdish marks over or under its line, or Latin letters", () => {
    const html = (text: string) => renderToStaticMarkup(<Title text={text} />);
    expect(html("وصل جديد")).not.toMatch(/data-sentence|data-marked|data-latin/);
    expect(html("Just dropped")).toContain("data-latin");
    expect(html("أحلى الهدايا والورد الطبيعي توصل لباب البيت بنفس اليوم بكل بغداد")).toContain("data-sentence");
    expect(html("سفرەکەت بڕازێنەوە")).toContain("data-marked");
  });

  it("takes its full size while it fits, and gives some up to stand on two lines, not three", () => {
    expect(pixels("وصل جديد", 88, 640)).toBe(88);
    const text = "صينيتك على ذوقك";
    const column = onTwoLines(text) * 80;
    expect(pixels(text, 88, column)).toBeCloseTo(80);
  });

  it("never sets a word wider than its column, nor a sentence over about four lines", () => {
    const word = "بالإلكترونيات";
    expect(pixels(word, 88, 300) * nameWidth(word)).toBeLessThanOrEqual(300.5);
    const sentence = "أحلى الهدايا والورد الطبيعي توصل لباب البيت بنفس اليوم بكل بغداد";
    expect((pixels(sentence, 88, 640) * nameWidth(sentence)) / 640).toBeLessThan(4);
  });
});
