import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/*
 * Inside an Arabic line a plain "25,000 IQD" reads "IQD 25,000": the number
 * goes with the Arabic beside it and the three letters do not. t() holds the
 * two together in every line it is given, and iqdAr() does it for the lines
 * lib/ writes without t(). An amount put beside Arabic any other way flips,
 * so this reads the code and names each place that does.
 */

const ROOT = join(__dirname, "..");
const ARABIC = /[\u0600-\u06FF]/;
const AMOUNTS = new Set(["formatIQD", "formatSignedIQD"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
  });
}

const calls = (node: ts.Node, names: ReadonlySet<string>): boolean =>
  ts.isCallExpression(node) && ts.isIdentifier(node.expression) && names.has(node.expression.text);
const holds = (node: ts.Node, test: (part: ts.Node) => boolean): boolean =>
  test(node) || (ts.forEachChild(node, (child) => holds(child, test) || undefined) ?? false);
const isT = (node: ts.Node) => calls(node, new Set(["t"]));
const isAmount = (node: ts.Node) => calls(node, AMOUNTS);

/** An Arabic text written by hand with an amount in it. */
function flipsInText(node: ts.Node): boolean {
  if (!ts.isTemplateExpression(node)) return false;
  const words = node.head.text + node.templateSpans.map((span) => span.literal.text).join("");
  return ARABIC.test(words) && node.templateSpans.some((span) => holds(span.expression, isAmount));
}

/** An amount drawn as a piece of its own right beside words in the same element. */
function flipsOnScreen(node: ts.Node): boolean {
  if (!ts.isJsxElement(node) && !ts.isJsxFragment(node)) return false;
  const pieces = node.children.flatMap((child) => (ts.isJsxExpression(child) && child.expression ? [child.expression] : []));
  const words = pieces.some((piece) => holds(piece, isT)) || node.children.some((child) => ts.isJsxText(child) && ARABIC.test(child.text));
  return words && pieces.some((piece) => isAmount(piece) || (ts.isConditionalExpression(piece) && (isAmount(piece.whenTrue) || isAmount(piece.whenFalse))));
}

function flips(name: string, source: string): string[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const read = (node: ts.Node, held: boolean) => {
    const inT = held || isT(node);
    if ((!inT && flipsInText(node)) || flipsOnScreen(node)) found.push(`${name}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    ts.forEachChild(node, (child) => read(child, inT));
  };
  read(file, false);
  return found;
}

describe("an amount inside an Arabic line", () => {
  it("is found where it would flip, and not where t(), iqdAr() or a box of its own holds it", () => {
    const flip = (source: string) => flips("line.tsx", source).length;
    expect(flip("const a = `المحفظة ${formatIQD(5)}`;")).toBe(1);
    expect(flip('const a = <p>{t("Wallet:", "المحفظة:")} {formatIQD(5)}</p>;')).toBe(1);
    expect(flip("const a = t(`Wallet ${formatIQD(5)}`, `المحفظة ${formatIQD(5)}`);")).toBe(0);
    expect(flip("const a = `المحفظة ${iqdAr(5)}`;")).toBe(0);
    expect(flip('const a = <p>{t("Wallet:", "المحفظة:")} <bdi>{formatIQD(5)}</bdi></p>;')).toBe(0);
  });

  it("is held together on every screen and in every line lib/ writes", () => {
    const withAmounts = ["app", "components", "lib"]
      .flatMap((dir) => sourceFiles(join(ROOT, dir)))
      .map((path) => ({ name: relative(ROOT, path), source: readFileSync(path, "utf8") }))
      .filter(({ source }) => /format(Signed)?IQD\(/.test(source));
    expect(withAmounts.length).toBeGreaterThan(40);
    expect(withAmounts.flatMap(({ name, source }) => flips(name, source))).toEqual([]);
  });
});
