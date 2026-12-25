"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePlayApp } from "@/hooks/use-play-app";
import { productKeys } from "@/hooks/use-products-query";
import { cardNote } from "@/lib/helper/card-note";
import { authedFetch, readApiJson } from "@/lib/authed-fetch";
import { reportError } from "@/lib/report-error";
import {
    HELPER_ERRORS,
    helperEventSchema,
    helperRunReplySchema,
    helperStatusSchema,
    HISTORY_MAX,
    HISTORY_TEXT_MAX,
    type HelperAsk,
    type HelperChange,
    type HelperError,
    type HelperEvent,
    type HelperRunReply,
    type HelperStatus,
} from "@/lib/helper/protocol";
import { useHelperStore, type HelperCardState, type HelperLine } from "@/store/use-helper-store";

/** The longest silence before the line counts as dead: longer than the server waits for one reply (lib/helper/answer.ts). */
const SILENCE_MS = 75_000;

const statusKey = (tenantId: string | null) => ["helper", "status", tenantId] as const;

/** Whether this shop has the helper. Off for everyone it was not switched on for. */
export function useHelperStatus() {
    const { user, tenantId } = useAuth();
    return useQuery<HelperStatus>({
        queryKey: statusKey(tenantId),
        queryFn: async () => {
            const res = await authedFetch("/api/helper");
            if (!res.ok) throw new Error(`Helper status answered HTTP ${res.status}`);
            return helperStatusSchema.parse(await readApiJson(res));
        },
        enabled: Boolean(user && tenantId),
        staleTime: 10 * 60_000,
        refetchOnWindowFocus: false,
    });
}

/** Why the server refused, in the panel's own words. */
async function refusal(res: Response): Promise<HelperError> {
    const body = await readApiJson<{ error?: unknown }>(res);
    const known = HELPER_ERRORS.find((code) => code === body.error);
    if (known) return known;
    if (res.status === 402) return "locked";
    return res.status === 429 ? "too_fast" : "failed";
}

/** Reads the answer line by line as it arrives. */
async function readEvents(res: Response, onEvent: (event: HelperEvent) => void): Promise<void> {
    if (!res.body) throw new Error("Helper answer had no body");
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        const parts = (rest + value).split("\n");
        rest = parts.pop() ?? "";
        for (const part of parts) if (part) onEvent(helperEventSchema.parse(JSON.parse(part)));
    }
}

/** The last lines as the next question sends them along: cut to size, with what became of their cards. */
export function historyOf(lines: readonly HelperLine[], states: Readonly<Record<string, HelperCardState>>): NonNullable<HelperAsk["history"]> {
    return lines
        .map((line) => {
            const note = line.from === "helper" ? cardNote(line.cards, states) : undefined;
            const text = line.text.trim().slice(0, HISTORY_TEXT_MAX).trim();
            // An answer that was only a card still has to say something.
            return { from: line.from, text: text || (note ? "…" : ""), ...(note ? { note } : {}) };
        })
        .filter((line) => line.text !== "")
        .slice(-HISTORY_MAX);
}

/** Asks a question and writes the answer into the conversation as it comes. */
export function useHelperAsk() {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const playApp = usePlayApp();
    const [busy, setBusy] = useState(false);
    const running = useRef<AbortController | null>(null);

    const stop = useCallback(() => running.current?.abort(), []);
    useEffect(() => stop, [stop, tenantId]);

    const ask = useCallback(
        async (question: string) => {
            if (running.current) return;
            const { lines, cardStates, add, patchAnswer } = useHelperStore.getState();
            const history = historyOf(lines, cardStates);
            const id = crypto.randomUUID();
            add({ id: crypto.randomUUID(), from: "me", text: question });
            add({ id, from: "helper", text: "", cards: [], error: null, writing: true });

            const abort = new AbortController();
            running.current = abort;
            setBusy(true);
            const fail = (error: HelperError) => patchAnswer(id, () => ({ error }));
            // A phone's or a café's connection can die without a word: don't spin forever.
            let silent = false;
            const giveUp = () => {
                silent = true;
                abort.abort();
            };
            let timer = setTimeout(giveUp, SILENCE_MS);
            try {
                const res = await authedFetch("/api/helper/ask", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ question, history, playApp, doing: true } satisfies HelperAsk),
                    signal: abort.signal,
                });
                if (!res.ok) {
                    fail(await refusal(res));
                    return;
                }
                let finished = false;
                await readEvents(res, (event) => {
                    clearTimeout(timer);
                    timer = setTimeout(giveUp, SILENCE_MS);
                    if (event.type === "text") patchAnswer(id, (line) => ({ text: line.text + event.text, doing: null }));
                    else if (event.type === "doing") patchAnswer(id, () => ({ doing: event.what }));
                    else if (event.type === "card") patchAnswer(id, (line) => ({ cards: [...line.cards, event.card] }));
                    else if (event.type === "error") fail(event.error);
                    else {
                        finished = true;
                        patchAnswer(id, () => ({ nothing: event.nothing }));
                        queryClient.setQueryData<HelperStatus>(statusKey(tenantId), { on: true, used: event.used, limit: event.limit });
                    }
                });
                // The line dropped half way: say so instead of leaving half an answer.
                if (!finished) fail("failed");
            } catch (error) {
                if (abort.signal.aborted) {
                    if (silent) fail("failed");
                    return;
                }
                reportError(error);
                fail("failed");
            } finally {
                clearTimeout(timer);
                patchAnswer(id, () => ({ writing: false }));
                running.current = null;
                setBusy(false);
            }
        },
        [playApp, queryClient, tenantId],
    );
    return { ask, stop, busy };
}

/** Runs the change on a card, then rereads what it moved. */
export function useHelperRun() {
    const queryClient = useQueryClient();
    return useMutation<HelperRunReply, Error, { token: string; kind: HelperChange["kind"] }>({
        mutationFn: async ({ token }) => {
            const res = await authedFetch("/api/helper/run", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token }),
            });
            const body = await readApiJson(res);
            const reply = helperRunReplySchema.safeParse(body);
            return reply.success ? reply.data : { ok: false, error: "failed" };
        },
        // Even when the answer was lost on the way: the change may have been made.
        onSettled: (_reply, _error, { kind }) => {
            const moved = kind === "expense" ? [["expenses"], ["finance-summary"]] : [productKeys.all];
            for (const queryKey of moved) void queryClient.invalidateQueries({ queryKey });
        },
        onError: (error) => reportError(error),
    });
}
