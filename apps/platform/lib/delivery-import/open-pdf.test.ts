import { expect, it } from "vitest";
import { openPdf } from "./open-pdf";

/** A one-page PDF that says "Statement 4500", built by hand. */
function smallPdf(): Uint8Array {
    const text = "BT /F1 12 Tf 20 100 Td (Statement 4500) Tj ET";
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ];
    let file = "%PDF-1.4\n";
    const starts = objects.map((body, i) => {
        const at = file.length;
        file += `${i + 1} 0 obj\n${body}\nendobj\n`;
        return at;
    });
    const table = file.length;
    file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
    file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`;
    return new TextEncoder().encode(file);
}

it("reads a real PDF with the worker it carries, not one looked up on disk", async () => {
    const pdf = await openPdf({ data: smallPdf(), verbosity: 0 });
    expect((await pdf.getText()).pages[0].text).toContain("Statement 4500");
    await pdf.destroy();
    const { PDFParse } = await import("pdf-parse");
    expect(PDFParse.setWorker()).toMatch(/^data:text\/javascript;base64,/);
});
