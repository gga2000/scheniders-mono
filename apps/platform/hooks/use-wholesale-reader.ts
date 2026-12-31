"use client";

import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { authedFetch } from "@/lib/authed-fetch";
import { GEMINI_REFUSAL_MESSAGE_KEY, readGeminiRefusal } from "@/lib/gemini-refusal";
import { UnreadablePhotoError } from "@/lib/product-photos/shrink";

type Lines = z.ZodType<{ lines: unknown[] }>;

interface Reader<Source extends { kind: string }, S extends Lines> {
    path: string;
    schema: S;
    /** The store's daily allowance, when the server does not say it. */
    perDay: number;
    /** What the server takes, and the photo as it was sent. */
    formOf: (source: Source) => Promise<{ form: FormData; photo: Blob | null }>;
    /** Its words: `limit`, `failed`, `noPhoto` and `nothing.<kind>` under this name. */
    words: "wholesale.read" | "wholesale.readBill";
}

/** Has something read by the server, one at a time, and says why when it could not be. */
export function useWholesaleReader<Source extends { kind: string }, S extends Lines>(reader: Reader<Source, S>, onHeard: (heard: z.output<S>, photo: Blob | null, source: Source) => void) {
    const { t } = useLanguage();
    const [reading, setReading] = useState<Source["kind"] | null>(null);
    /** The draft as it is when the answer comes, not as it was when the reading began. */
    const heardNow = useRef(onHeard);
    useEffect(() => { heardNow.current = onHeard; }, [onHeard]);
    /** A window closed while it reads: the answer has no draft to go on. */
    const stop = useRef<AbortController | null>(null);
    useEffect(() => () => stop.current?.abort(), []);

    const read = async (source: Source) => {
        const { path, schema, perDay, formOf, words } = reader;
        const call = new AbortController();
        stop.current = call;
        setReading(source.kind);
        try {
            const { form, photo } = await formOf(source);
            const response = await authedFetch(path, { method: "POST", body: form, signal: call.signal });
            const refused = await readGeminiRefusal(response);
            if (refused) return toast.error(t(GEMINI_REFUSAL_MESSAGE_KEY[refused]));
            if (response.status === 429) return toast.error(t(`${words}.limit`, { n: response.headers.get("X-RateLimit-Limit") ?? String(perDay) }));
            if (!response.ok) return toast.error(t(`${words}.failed`));
            const answer: { data: unknown } = await response.json();
            const heard: z.output<S> = schema.parse(answer.data);
            if (!heard.lines.length) return toast.warning(t(`${words}.nothing.${source.kind}`));
            heardNow.current(heard, photo, source);
        } catch (error) {
            if (call.signal.aborted) return;
            console.error(`Could not read it (${path}):`, error);
            toast.error(t(error instanceof UnreadablePhotoError ? `${words}.noPhoto` : `${words}.failed`));
        } finally {
            setReading(null);
        }
    };
    return { reading, read };
}
