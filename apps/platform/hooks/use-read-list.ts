"use client";

import { photoFromFile } from "@/lib/product-photos/shrink";
import { heardListSchema, LIST_READS_A_DAY, type HeardList } from "@/lib/wholesale/heard-list";
import { useWholesaleReader } from "./use-wholesale-reader";

export type ListToRead = { kind: "voice"; clip: Blob } | { kind: "photo"; file: File } | { kind: "message"; text: string };

/** What the server takes: a camera photo leaves the phone small, for a weak line. */
async function formOf(source: ListToRead): Promise<{ form: FormData; photo: Blob | null }> {
    const form = new FormData();
    if (source.kind === "message") form.set("message", source.text);
    if (source.kind === "voice") form.set("audio", source.clip, "list");
    const photo = source.kind === "photo" ? await photoFromFile(source.file) : null;
    if (photo) form.set("image", photo, "list.jpg");
    return { form, photo };
}

const LIST = { path: "/api/wholesale/read-list", schema: heardListSchema, perDay: LIST_READS_A_DAY, formOf, words: "wholesale.read" } as const;

/** Reads a list said, photographed or pasted. */
export const useReadList = (onHeard: (heard: HeardList, photo: Blob | null) => void) => useWholesaleReader(LIST, onHeard);
