/**
 * Room a multipart body needs past its fields' own bytes: the boundaries,
 * each part's headers, and small fields such as the language.
 */
export const FORM_OVERHEAD_BYTES = 64 * 1024;

/**
 * True when the request says, before its body is read, that the body is
 * bigger than `maxBytes` plus a form's own overhead (audit C-08): parsing the
 * form reads the whole body into memory first, so a recording past the cap
 * is refused unread. A missing or malformed Content-Length says nothing, and
 * the parsed file's own size is still checked.
 */
export function declaresTooLarge(request: Request, maxBytes: number): boolean {
    const declared = request.headers.get("content-length")?.trim();
    if (!declared || !/^\d+$/.test(declared)) return false;
    return Number(declared) > maxBytes + FORM_OVERHEAD_BYTES;
}
