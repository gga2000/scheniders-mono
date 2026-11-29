/**
 * A digital product's file lives in the private `digital-files` bucket, one
 * folder per shop: `<tenant_id>/<uuid>.<ext>`. Its link alone opens nothing:
 * a member who may edit the shop's products opens it through a signed link
 * that runs out (migration 20261129215259_digital_files_private_bucket.sql).
 *
 * The product keeps the file in `download_url` as the object's authenticated
 * storage URL, which needs a signed link or a session to read. A link the
 * merchant pastes (their own hosting) is kept as it is.
 *
 * download_url is merchant-editable text: code that signs a file for a buyer
 * with the service role must first check that the path's folder is the
 * product's own shop (`digitalFilePathOf` gives the path; its first segment
 * is the tenant id).
 */

export const DIGITAL_FILES_BUCKET = "digital-files";

/** The bucket's file_size_limit. */
export const DIGITAL_FILE_MAX_BYTES = 100 * 1024 * 1024;

/**
 * The kinds of file a shop can sell, by extension, and the type each is
 * stored under. The bucket's allowed_mime_types is exactly these types. Any
 * other kind goes in a ZIP. Nothing here renders as a web page (no HTML, no
 * SVG), so a signed link can only ever show or download the file.
 */
export const DIGITAL_FILE_TYPES = {
    pdf: "application/pdf",
    epub: "application/epub+zip",
    zip: "application/zip",
    rar: "application/vnd.rar",
    "7z": "application/x-7z-compressed",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    mp4: "video/mp4",
    mov: "video/quicktime",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
} as const satisfies Record<string, string>;

export type DigitalFileExt = keyof typeof DIGITAL_FILE_TYPES;

const isDigitalFileExt = (ext: string): ext is DigitalFileExt => Object.hasOwn(DIGITAL_FILE_TYPES, ext);

/** The extension and stored type for a file the merchant picked, or null when the shop cannot sell that kind. */
export function digitalFileType(fileName: string): { ext: DigitalFileExt; contentType: string } | null {
    const dot = fileName.lastIndexOf(".");
    if (dot < 0) return null;
    const ext = fileName.slice(dot + 1).toLowerCase();
    return isDigitalFileExt(ext) ? { ext, contentType: DIGITAL_FILE_TYPES[ext] } : null;
}

/** Where a new file goes: the shop's own folder, under a name nobody can guess. */
export function digitalFilePath(tenantId: string, ext: DigitalFileExt, id: string = crypto.randomUUID()): string {
    return `${tenantId}/${id}.${ext}`;
}

const AUTHENTICATED_PREFIX = `/storage/v1/object/authenticated/${DIGITAL_FILES_BUCKET}/`;
const OBJECT_PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/;

/** What the product stores for an uploaded file: its object's authenticated URL. */
export function digitalFileRef(supabaseUrl: string, path: string): string {
    return new URL(AUTHENTICATED_PREFIX + path, supabaseUrl).toString();
}

/** The object path when `downloadUrl` is a file in our private bucket, or null for any other link. */
export function digitalFilePathOf(downloadUrl: string, supabaseUrl: string): string | null {
    // Not a link at all (e.g. half-typed in the field): not our file.
    if (!URL.canParse(downloadUrl)) return null;
    const url = new URL(downloadUrl);
    if (url.origin !== new URL(supabaseUrl).origin || !url.pathname.startsWith(AUTHENTICATED_PREFIX)) return null;
    const path = url.pathname.slice(AUTHENTICATED_PREFIX.length);
    return OBJECT_PATH.test(path) ? path : null;
}
