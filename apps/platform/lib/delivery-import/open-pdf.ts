import type { LoadParameters, PDFParse } from "pdf-parse";

/**
 * Opens a PDF for reading its text and tables.
 *
 * The reader needs drawing classes that Node lacks and a worker file, and it
 * looks for both by itself at run time, where the build cannot see it: they
 * were left out of the deploy and every upload crashed. "pdf-parse/worker"
 * carries both. It must finish loading before "pdf-parse" starts, so the two
 * are not plain imports, which the bundler starts together.
 */
export async function openPdf(options: LoadParameters): Promise<PDFParse> {
    const { getData } = await import("pdf-parse/worker");
    const { PDFParse } = await import("pdf-parse");
    PDFParse.setWorker(getData());
    return new PDFParse(options);
}
