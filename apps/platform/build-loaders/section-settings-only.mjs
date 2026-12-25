// Turbopack loader (next.config.ts): the browser's copy of a store section
// keeps its settings and leaves out its drawing.
//
// The store editor reads each section's name, schema and defaults; the store
// itself draws the page, inside the editor's preview frame. So `render` goes,
// and with it every import, function and constant that only the drawing used.
// The bundler would not take those out: it keeps an unused import unless it can
// prove the file harmless, and a file that reaches React never passes.
//
// The server's copy is untouched. Lines taken out stay as empty lines, so line
// numbers in error reports stay right.

import ts from "typescript";

const DRAWING = /^ {2}render: .+,$/m;
const NOT_HERE = '  render: () => { throw new Error("Section drawings are not in the merchant app\'s browser code (build-loaders/section-settings-only.mjs)"); },';

/**
 * @param {string} source
 * @returns {string}
 */
export default function sectionSettingsOnly(source) {
  return source.includes("registerSection(") ? withoutLeftovers(source.replace(DRAWING, () => NOT_HERE)) : source;
}

/** The file without the top-level code that nothing in it needs any more. */
function withoutLeftovers(source) {
  const file = ts.createSourceFile("section.tsx", source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const parts = file.statements.map((node) => ({ node, names: privateNames(node), needed: false }));
  const need = (part) => {
    part.needed = true;
    if (ts.isImportDeclaration(part.node)) return;
    const used = words(part.node);
    for (const other of parts) if (!other.needed && other.names?.some((name) => used.has(name))) need(other);
  };
  for (const part of parts) if (!part.names && !part.needed) need(part);

  let kept = source;
  for (const { node, needed } of parts.reverse()) {
    if (needed) continue;
    const from = node.getStart(file);
    kept = kept.slice(0, from) + kept.slice(from, node.end).replace(/[^\n]/g, "") + kept.slice(node.end);
  }
  return kept;
}

/** The names a top-level statement gives to its own file, or null when it
 *  matters by itself: an export, or a call like registerSection(). */
function privateNames(node) {
  if (ts.isImportDeclaration(node)) return node.importClause ? [...words(node.importClause)] : null;
  if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) return null;
  if (ts.isVariableStatement(node)) return node.declarationList.declarations.flatMap((d) => [...words(d.name)]);
  const isDeclaration = ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node);
  return isDeclaration ? [node.name.text] : null;
}

/** Every name written inside a piece of code. A property that happens to share
 *  a name counts too, which can only keep more. */
function words(node, found = new Set()) {
  if (ts.isIdentifier(node)) found.add(node.text);
  ts.forEachChild(node, (child) => void words(child, found));
  return found;
}
