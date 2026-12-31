"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { authedFetch } from "@/lib/authed-fetch";
import { GEMINI_REFUSAL_MESSAGE_KEY, readGeminiRefusal } from "@/lib/gemini-refusal";
import { photoFromFile, UnreadablePhotoError } from "@/lib/product-photos/shrink";
import { heardListSchema, LIST_READS_A_DAY, type HeardList } from "@/lib/wholesale/heard-list";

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

/** Reads a list said, photographed or pasted (/api/wholesale/read-list), one at a time, and says why when it could not. */
export function useReadList(onHeard: (heard: HeardList, photo: Blob | null) => void) {
    const { t } = useLanguage();
    const [reading, setReading] = useState<ListToRead["kind"] | null>(null);
    /** The list as it is when the answer comes, not as it was when the reading began. */
    const heardNow = useRef(onHeard);
    useEffect(() => { heardNow.current = onHeard; }, [onHeard]);
    /** A window closed while it reads: the answer has no list to go on. */
    const stop = useRef<AbortController | null>(null);
    useEffect(() => () => stop.current?.abort(), []);

    const read = async (source: ListToRead) => {
        const call = new AbortController();
        stop.current = call;
        setReading(source.kind);
        try {
            const { form, photo } = await formOf(source);
            const response = await authedFetch("/api/wholesale/read-list", { method: "POST", body: form, signal: call.signal });
            const refused = await readGeminiRefusal(response);
            if (refused) return toast.error(t(GEMINI_REFUSAL_MESSAGE_KEY[refused]));
            if (response.status === 429) return toast.error(t("wholesale.read.limit", { n: response.headers.get("X-RateLimit-Limit") ?? String(LIST_READS_A_DAY) }));
            if (!response.ok) return toast.error(t("wholesale.read.failed"));
            const answer: { data: unknown } = await response.json();
            const heard = heardListSchema.parse(answer.data);
            if (!heard.lines.length) return toast.warning(t(`wholesale.read.nothing.${source.kind}`));
            heardNow.current(heard, photo);
        } catch (error) {
            if (call.signal.aborted) return;
            console.error("Could not read the list:", error);
            toast.error(t(error instanceof UnreadablePhotoError ? "wholesale.read.noPhoto" : "wholesale.read.failed"));
        } finally {
            setReading(null);
        }
    };
    return { reading, read };
}
