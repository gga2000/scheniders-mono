import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
    DIGITAL_FILES_BUCKET,
    DIGITAL_FILE_MAX_BYTES,
    DIGITAL_FILE_TYPES,
    digitalFilePath,
    digitalFilePathOf,
    digitalFileRef,
    digitalFileType,
} from "./digital-file";

const SUPABASE = "https://ref.supabase.co";
const TENANT = "10000000-0000-4000-8000-00000000000a";
const ID = "a2222222-2222-4222-8222-222222222222";

describe("digitalFileType", () => {
    it("names the stored type by the file's extension, whatever its case", () => {
        expect(digitalFileType("Course Book.PDF")).toEqual({ ext: "pdf", contentType: "application/pdf" });
        expect(digitalFileType("presets.v2.zip")).toEqual({ ext: "zip", contentType: "application/zip" });
        expect(digitalFileType("lesson.mp4")).toEqual({ ext: "mp4", contentType: "video/mp4" });
    });

    it.each(["page.html", "logo.svg", "run.exe", "script.js", "notes", "archive.", ".hidden-pdf", "x.constructor", "x.__proto__"])(
        "refuses %s",
        (name) => {
            expect(digitalFileType(name)).toBeNull();
        },
    );
});

describe("digitalFilePath", () => {
    it("puts the file in the shop's folder under an unguessable name", () => {
        expect(digitalFilePath(TENANT, "pdf", ID)).toBe(`${TENANT}/${ID}.pdf`);
        expect(digitalFilePath(TENANT, "zip")).toMatch(new RegExp(`^${TENANT}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\\.zip$`));
    });
});

describe("digitalFileRef / digitalFilePathOf", () => {
    const path = `${TENANT}/${ID}.pdf`;

    it("stores the object's authenticated URL, which opens nothing without a session", () => {
        const ref = digitalFileRef(SUPABASE, path);
        expect(ref).toBe(`${SUPABASE}/storage/v1/object/authenticated/${DIGITAL_FILES_BUCKET}/${path}`);
        expect(ref).not.toContain("/object/public/");
        expect(digitalFilePathOf(ref, SUPABASE)).toBe(path);
    });

    it.each([
        ["a pasted link", "https://drive.example/file.zip"],
        ["an old public product-images link", `${SUPABASE}/storage/v1/object/public/product-images/digital/x/1.pdf`],
        ["another project", `https://other.supabase.co/storage/v1/object/authenticated/${DIGITAL_FILES_BUCKET}/${path}`],
        ["another bucket", `${SUPABASE}/storage/v1/object/authenticated/chat-attachments/${path}`],
        ["a path outside the shape", `${SUPABASE}/storage/v1/object/authenticated/${DIGITAL_FILES_BUCKET}/${TENANT}/../x.pdf`],
        ["half-typed text", "https://"],
        ["not a link", "my file"],
    ])("treats %s as not our private file", (_name, url) => {
        expect(digitalFilePathOf(url, SUPABASE)).toBeNull();
    });
});

describe("the digital-files bucket", () => {
    const migration = readFileSync(
        join(__dirname, "../../../packages/supabase/migrations/20261129215259_digital_files_private_bucket.sql"),
        "utf8",
    );

    it("takes exactly the types the editor stores files under", () => {
        const list = /ARRAY\[([\s\S]*?)\]/.exec(migration)?.[1] ?? "";
        const bucketTypes = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
        expect(new Set(bucketTypes)).toEqual(new Set(Object.values(DIGITAL_FILE_TYPES)));
    });

    it("has the editor's size limit", () => {
        expect(migration).toContain(`'digital-files', 'digital-files', false, ${DIGITAL_FILE_MAX_BYTES},`);
    });
});
