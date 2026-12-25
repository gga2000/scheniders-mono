// Turbopack loader (next.config.ts): the browser's copy of a store section
// keeps its settings and leaves out its drawing.
//
// The store editor reads each section's name, schema and defaults; the store
// itself draws the page, inside the editor's preview frame. Without this,
// /store/edit downloads the drawing code of every section and every template
// look (83 KB gzipped on 24 Dec 2026) and never runs it. With `render` gone,
// the bundler drops whatever only the drawing used.
//
// The server's copy is untouched. One line is swapped for one line, so line
// numbers in error reports stay right.

const DRAWING = /^ {2}render: .+,$/m;
const NOT_HERE = '  render: () => { throw new Error("Section drawings are not in the merchant app\'s browser code (build-loaders/section-settings-only.js)"); },';

module.exports = function sectionSettingsOnly(source) {
  return source.includes("registerSection(") ? source.replace(DRAWING, () => NOT_HERE) : source;
};
