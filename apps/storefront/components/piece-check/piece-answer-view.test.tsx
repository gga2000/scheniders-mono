import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PieceAnswerView, type PieceLookup } from "./piece-answer-view";

const product = { name: "Perseviron", display_name: "بيرسيفيرون", image_url: null, size_ml: 100, variant: null };
const sold = { state: "sold", product, number: "K7M2QX94TB", sold_on: "2026-12-12", times: 1, phones: 1, copied: false } as const;

function show(lookup: PieceLookup | null, askHref: string | null = "https://wa.me/9647701234567") {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(
    <PieceAnswerView lookup={lookup} code={lookup ? "K7M2QX94TB" : ""} locale="ar" today="2026-12-24" shop={{ name: "عطور الرافدين", logo: null }} fontClass="" formAction="/check" askHref={askHref} />,
  );
  return { heading: page.querySelector("h1")?.textContent, words: page.textContent ?? "", box: page.querySelector("input"), ask: page.querySelector("a")?.textContent ?? null };
}

describe("PieceAnswerView", () => {
  it("says the piece came from the shop, when, and that it is the first look", () => {
    const { heading, words, ask } = show(sold);
    expect(heading).toBe("هاي القطعة من عدنا");
    for (const said of ["12 كانون الأول", "K7M2QX94TB", "أول مرة", "بيرسيفيرون"]) expect(words).toContain(said);
    expect(ask).toBeNull();
  });

  it("warns of a copied code with the counts, and hides what a copy would borrow", () => {
    const { heading, words, ask } = show({ ...sold, times: 40, phones: 31, copied: true });
    expect(heading).toBe("انتبه، الكود منسوخ");
    expect(words).toContain("40 مرة من 31 تلفون");
    expect(words).not.toContain("12 كانون الأول");
    expect(ask).toBe("اسأل المتجر");
  });

  it("lets an unknown number be typed again, and shows no chat for a shop without one", () => {
    const { box, ask } = show({ state: "unknown" }, null);
    expect(box?.value).toBe("K7M2QX94TB");
    expect(ask).toBeNull();
  });

  it("asks for the number when none was given", () => {
    const { heading, box } = show(null);
    expect(heading).toBe("تأكد من قطعتك");
    expect(box?.value).toBe("");
  });
});
