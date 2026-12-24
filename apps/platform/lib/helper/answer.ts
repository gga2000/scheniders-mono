import Anthropic from "@anthropic-ai/sdk";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { providerBaseUrls } from "@/lib/env";
import type { McpCaller } from "@/lib/mcp/caller";
import { baghdadTime } from "@/lib/mcp/format";
import { McpToolError } from "@/lib/mcp/tool";
import { addTokens, HELPER_MODEL, MAX_OUTPUT_TOKENS, MAX_ROUNDS, NO_TOKENS, type HelperTokens } from "@/lib/helper/model";
import { PhoneMarks } from "@/lib/helper/phones";
import { HELPER_PROMPT, helperToday } from "@/lib/helper/prompt";
import type { helperAskSchema, HelperEvent } from "@/lib/helper/protocol";
import type { HelperContext, HelperTool } from "@/lib/helper/tool";
import { toolsFor } from "@/lib/helper/tools";

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;

export type HelperOutcome = {
    outcome: "answered" | "declined" | "failed";
    tokens: HelperTokens;
    tools: string[];
};

/** Runs one tool the model asked for. A refusal it can act on goes back as words; anything else is reported. */
async function runTool(tools: readonly HelperTool[], ctx: HelperContext, name: string, input: unknown): Promise<{ text: string; failed: boolean }> {
    const tool = tools.find((t) => t.name === name);
    if (!tool) return { text: "There is no such tool.", failed: true };
    const parsed = tool.input.safeParse(input);
    if (!parsed.success) return { text: `Wrong input: ${z.prettifyError(parsed.error)}`, failed: true };
    try {
        return { text: await tool.run(ctx, parsed.data), failed: false };
    } catch (err) {
        if (err instanceof McpToolError) return { text: err.message, failed: true };
        Sentry.captureException(err, { extra: { helperTool: name, tenantId: ctx.caller.tenantId } });
        return { text: "This could not be read right now. Tell the person to try again in a minute.", failed: true };
    }
}

/**
 * Answers one question: asks the model, runs what it asks for on our server
 * with the person's own rights, and hands its words and the cards to `emit`
 * as they come. Never throws; the outcome says how it ended and what it cost.
 */
export async function answerQuestion(options: {
    apiKey: string;
    caller: McpCaller;
    ask: z.output<typeof helperAskSchema>;
    signal: AbortSignal;
    emit: (event: HelperEvent) => void;
}): Promise<HelperOutcome> {
    const { apiKey, caller, ask, signal, emit } = options;
    let tokens = NO_TOKENS;
    const used: string[] = [];
    const end = (outcome: HelperOutcome["outcome"]): HelperOutcome => ({ outcome, tokens, tools: used });

    try {
        const client = new Anthropic({ apiKey, baseURL: providerBaseUrls.ANTHROPIC_API_BASE_URL, maxRetries: 1, timeout: 60_000 });
        const phones = new PhoneMarks();
        const ctx: HelperContext = { caller, phones, playApp: ask.playApp, card: (card) => emit({ type: "card", card }) };
        const tools = await toolsFor(caller);
        const now = new Date();
        const [today, time] = baghdadTime(now.toISOString()).split(" ");
        const weekday = now.toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Baghdad" });

        // A conversation starts with the person: the panel keeps only the last few lines, so the first may be an answer.
        const firstAsked = ask.history.findIndex((line) => line.from === "me");
        const messages: BetaMessageParam[] = [
            ...(firstAsked < 0 ? [] : ask.history.slice(firstAsked)).map(({ from, text }): BetaMessageParam => ({ role: from === "me" ? "user" : "assistant", content: phones.swap(text) })),
            { role: "user", content: phones.swap(ask.question) },
        ];

        for (let round = 0; round < MAX_ROUNDS; round++) {
            const stream = client.beta.messages.stream(
                {
                    model: HELPER_MODEL,
                    max_tokens: MAX_OUTPUT_TOKENS,
                    // A lookup and a short answer: more thinking only costs time.
                    output_config: { effort: "low" },
                    betas: ["server-side-fallback-2026-07-01"],
                    fallbacks: "default",
                    system: [
                        { type: "text", text: HELPER_PROMPT, cache_control: { type: "ephemeral" } },
                        { type: "text", text: helperToday({ today, weekday, time }) },
                    ],
                    tools: tools.map((t) => ({
                        name: t.name,
                        description: t.description,
                        input_schema: z.toJSONSchema(t.input, { io: "input" }) as Anthropic.Beta.Messages.BetaTool.InputSchema,
                    })),
                    messages,
                },
                { signal },
            );
            stream.on("text", (text) => emit({ type: "text", text }));
            const reply = await stream.finalMessage();
            tokens = addTokens(tokens, {
                input: reply.usage.input_tokens,
                output: reply.usage.output_tokens,
                cacheWrite: reply.usage.cache_creation_input_tokens ?? 0,
                cacheRead: reply.usage.cache_read_input_tokens ?? 0,
            });

            if (reply.stop_reason === "refusal") {
                emit({ type: "error", error: "declined" });
                return end("declined");
            }
            if (reply.stop_reason === "end_turn") return end("answered");
            // Cut short or broken: its tool calls may be half written, so none runs.
            if (reply.stop_reason !== "tool_use") throw new Error(`Helper stopped early: ${reply.stop_reason}`);

            const calls = reply.content.filter((b) => b.type === "tool_use");
            // Cards appear in the order they were asked for, so one at a time.
            const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
            for (const call of calls) {
                used.push(call.name);
                const { text, failed } = await runTool(tools, ctx, call.name, call.input);
                results.push({ type: "tool_result", tool_use_id: call.id, content: text, is_error: failed });
            }
            messages.push({ role: "assistant", content: reply.content }, { role: "user", content: results });
        }
        throw new Error(`Helper gave no answer in ${MAX_ROUNDS} rounds`);
    } catch (err) {
        // The person closed the panel: nobody is waiting, and what ran is still counted.
        if (signal.aborted) return end("answered");
        Sentry.captureException(err, { extra: { tenantId: caller.tenantId, tools: used } });
        emit({ type: "error", error: "failed" });
        return end("failed");
    }
}
