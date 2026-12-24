import { constants, inflateSync } from "node:zlib";

/**
 * Refuses a statement file that would unpack to far more than a statement
 * holds, before the PDF reader opens it. An 80 KB file of packed blanks took
 * 2 GB of memory and 9 seconds (security audit 24 Dec 2026, C-04). Real
 * statements are a few hundred KB of text and fonts.
 */

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_STREAM_BYTES = 4 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 24 * 1024 * 1024;

export class StatementFileError extends Error {}

export function assertReadablePdf(file: Buffer): void {
    if (file.length > MAX_PDF_BYTES) throw new StatementFileError("The file is too large for a statement");
    // The PDF header may sit after a few stray bytes.
    if (!file.subarray(0, 1024).includes("%PDF-")) throw new StatementFileError("File must be a PDF");

    let unpacked = 0;
    for (let at = file.indexOf("stream"); at !== -1; at = file.indexOf("stream", at + 6)) {
        if (file.subarray(at - 3, at).toString("latin1") === "end") continue;
        let start = at + 6;
        if (file[start] === 0x0d) start++;
        if (file[start] === 0x0a) start++;
        unpacked += unpackedSize(file.subarray(start));
        if (unpacked > MAX_UNPACKED_BYTES) throw new StatementFileError("The file is too large for a statement");
    }
}

/** Bytes a packed stream opens to; 0 when it is not packed this way (a picture, plain text). */
function unpackedSize(data: Buffer): number {
    try {
        return inflateSync(data, { maxOutputLength: MAX_STREAM_BYTES, finishFlush: constants.Z_SYNC_FLUSH }).length;
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") {
            throw new StatementFileError("The file is too large for a statement");
        }
        return 0;
    }
}
