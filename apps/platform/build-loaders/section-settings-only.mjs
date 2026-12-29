// Turbopack loader (next.config.ts): the browser's copy of a store section
// keeps its settings and leaves out what only the store asks of it.
//
// The store editor reads each section's name, schema and defaults; the store
// itself draws the page, inside the editor's preview frame, and works out which
// products a section picks or shows. So `render`, `shows` and `picks` go, and
// with them every import, function and constant that only they used. The bundler
// would not take those out: it keeps an unused import unless it can prove the
// file harmless, and a file that reaches React never passes.
//
// The server's copy is untouched. Lines taken out stay as empty lines, so line
// numbers in error reports stay right.

import ts from "typescript";

const STORE_ONLY = new Set(["render", "shows", "picks"]);
const notHere = (name) => `${name}: () => { throw new Error("Section drawings are not in the merchant app's browser code (build-loaders/section-settings-only.mjs)"); }`;

/**
 * @param {string} source
 * @returns {string}
 */
export default function sectionSettingsOnly(source) {
  return source.includes("registerSection(") ? withoutLeftovers(withoutStoreOnly(source)) : source;
}

const parsed = (source) => ts.createSourceFile("section.tsx", source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);

/** `source` with `text` where `node` stood, on as many lines as before. */
function put(source, file, node, text) {
  const from = node.getStart(file);
  return source.slice(0, from) + text + source.slice(from, node.end).replace(/[^\n]/g, "") + source.slice(node.end);
}

/** The file with a stand-in for each part of its definition that only the store asks for. */
function withoutStoreOnly(source) {
  const file = parsed(source);
  const parts = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((node) => node.declarationList.declarations.map((d) => d.initializer))
    .filter((value) => value && ts.isObjectLiteralExpression(value) && ["type", "render"].every((name) => value.properties.some((part) => part.name?.text === name)))
    .flatMap((definition) => definition.properties.filter((part) => STORE_ONLY.has(part.name?.text)));
  return parts.reverse().reduce((kept, part) => put(kept, file, part, notHere(part.name.text)), source);
}

/** The file without the top-level code that nothing in it needs any more. */
function withoutLeftovers(source) {
  const file = parsed(source);
  const parts = file.statements.map((node) => ({ node, names: privateNames(node), needed: false }));
  const need = (part) => {
    part.needed = true;
    if (ts.isImportDeclaration(part.node)) return;
    const used = words(part.node);
    for (const other of parts) if (!other.needed && other.names?.some((name) => used.has(name))) need(other);
  };
  for (const part of parts) if (!part.names && !part.needed) need(part);

  return parts.reverse().reduce((kept, { node, needed }) => (needed ? kept : put(kept, file, node, "")), source);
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
