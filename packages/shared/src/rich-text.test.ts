/// <reference types="vitest/globals" />
import { describe, expect, it } from "vitest";
import { isRichText, plainTextToRich, readRichText, richTextToPlain } from "./rich-text";

// Exactly as the merchant app's editor saves it.
const DRILL =
  '<h2>دريل دقاق</h2><p style="text-align: right">يثقب <strong>الحديد</strong> والخشب</p><p></p><ul><li><p>سرعتين</p></li><li><p>ويا جنطة &amp; 4 بريمات</p></li></ul><p>شوف <a target="_blank" rel="noopener" class="text-blue-600" href="https://example.com/a?b=1&amp;c=2">الدليل</a></p>';

describe("rich text", () => {
  it("leaves plain text exactly as it was typed", () => {
    const typed = "قياس < 40\n\nسطر  ثاني & ثالث <3";
    expect(isRichText(typed)).toBe(false);
    expect(richTextToPlain(typed)).toBe(typed);
  });

  it("reads headings, paragraphs, lists, bold words and links", () => {
    expect(readRichText(DRILL)).toEqual([
      { kind: "heading", runs: [{ text: "دريل دقاق" }] },
      { kind: "text", align: "right", runs: [{ text: "يثقب " }, { text: "الحديد", marks: ["strong"] }, { text: " والخشب" }] },
      { kind: "list", ordered: false, items: [[{ text: "سرعتين" }], [{ text: "ويا جنطة & 4 بريمات" }]] },
      { kind: "text", runs: [{ text: "شوف " }, { text: "الدليل", href: "https://example.com/a?b=1&c=2" }] },
    ]);
  });

  it("turns them into words with their line breaks", () => {
    expect(richTextToPlain(DRILL)).toBe("دريل دقاق\nيثقب الحديد والخشب\n\n• سرعتين\n• ويا جنطة & 4 بريمات\n\nشوف الدليل");
    expect(richTextToPlain("<ol><li><p>أول</p></li><li><p>ثاني</p></li></ol>")).toBe("1. أول\n2. ثاني");
    expect(richTextToPlain("<p>سطر<br>ثاني</p>")).toBe("سطر\nثاني");
    expect(richTextToPlain("<p></p>")).toBe("");
  });

  it("keeps the words of the editor's other blocks: a quote, a code line, a rule", () => {
    expect(richTextToPlain("<blockquote><p>قول</p></blockquote><hr><pre><code>A-100</code></pre>")).toBe("قول\n\nA-100");
    expect(isRichText("<pre><code>A-100</code></pre>")).toBe(true);
  });

  it("starts a new list after the words between two lists", () => {
    const kinds = readRichText("<ul><li>a</li></ul><p>x</p><ol><li>b</li><li>c</li></ol>").map((b) => (b.kind === "list" ? b.items.length : b.kind));
    expect(kinds).toEqual([1, "text", 2]);
  });

  it("keeps a list inside a list as lines of the same list", () => {
    expect(readRichText("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c</p></li></ul>")).toEqual([
      { kind: "list", ordered: false, items: [[{ text: "a" }], [{ text: "b" }], [{ text: "c" }]] },
    ]);
  });

  it("never lets markup through: scripts go, other tags leave their words, odd links lose their address", () => {
    const hostile = '<p>ok<script>alert(1)</script><img src=x onerror="alert(1)"> <a href="javascript:alert(1)">tap</a> <a href="//evil.example">x</a> &lt;b&gt;</p>';
    expect(readRichText(hostile)).toEqual([{ kind: "text", runs: [{ text: "ok" }, { text: " " }, { text: "tap" }, { text: " " }, { text: "x" }, { text: " <b>" }] }]);
    expect(richTextToPlain("<p>&amp;lt;script&amp;gt;</p>")).toBe("&lt;script&gt;");
  });

  it("hands plain text to the editor with its lines, and gets the same words back", () => {
    const typed = "سطر أول\nسطر ثاني\n\nفقرة < ثانية & أخيرة";
    const rich = plainTextToRich(typed);
    expect(rich).toBe("<p>سطر أول<br>سطر ثاني</p><p>فقرة &lt; ثانية &amp; أخيرة</p>");
    expect(richTextToPlain(rich)).toBe(typed);
    expect(plainTextToRich(DRILL)).toBe(DRILL);
    expect(plainTextToRich("")).toBe("");
  });
});
