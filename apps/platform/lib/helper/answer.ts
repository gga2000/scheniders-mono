import Anthropic from "@anthropic-ai/sdk";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { providerBaseUrls } from "@/lib/env";
import type { McpCaller } from "@/lib/mcp/caller";
import { baghdadTime } from "@/lib/mcp/format";
import { McpToolError } from "@/lib/mcp/tool";
import {
    addTokens,
    HELPER_MODEL,
    MAX_CALLS_PER_ROUND,
    MAX_OUTPUT_TOKENS,
    MAX_RESULT_CHARS,
    MAX_ROUNDS,
    NO_TOKENS,
    QUESTION_SOFT_MICRO_USD,
    replyCostMicroUsd,
    type HelperTokens,
} from "@/lib/helper/model";
import { PhoneMarks } from "@/lib/helper/phones";
import { HELPER_PROMPT, helperToday } from "@/lib/helper/prompt";
import type { helperAskSchema, HelperEvent } from "@/lib/helper/protocol";
import type { HelperContext, HelperTool } from "@/lib/helper/tool";
import { toolsFor } from "@/lib/helper/tools";

type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;

export type HelperOutcome = {
    outcome: "answered" | "declined" | "failed";
    tokens: HelperTokens;
    costMicroUsd: number;
    tools: string[];
    /** He looked, there was nothing, and no card says otherwise. */
    nothing: boolean;
};

const cut = (text: string) => (text.length <= MAX_RESULT_CHARS ? text : `${text.slice(0, MAX_RESULT_CHARS)}\n[Cut here: the rest was too long. Say the list is not whole.]`);

const tokensOf = ({ usage }: BetaMessage): HelperTokens => ({
    input: usage.input_tokens,
    output: usage.output_tokens,
    cacheWrite: usage.cache_creation_input_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
});

/**
 * A reply as the next call may send it back. When another model took over half
 * way (a `fallback` block), only the first model's words may go back; its
 * thinking and its lookups may not.
 */
function replayable(content: BetaMessage["content"]): BetaMessage["content"] {
    const at = content.findLastIndex((block) => block.type === "fallback");
    return at < 0 ? content : content.filter((block, i) => i >= at || block.type === "text");
}

/**
 * The conversation so far. It starts with the person: the panel keeps only the
 * last few lines, so the first may be an answer. What became of a card is told
 * with the person's next words, never as something the helper said.
 */
function conversation(ask: z.output<typeof helperAskSchema>, phones: PhoneMarks): BetaMessageParam[] {
    const firstAsked = ask.history.findIndex((line) => line.from === "me");
    const lines = firstAsked < 0 ? [] : ask.history.slice(firstAsked);
    let note = "";
    const mine = (text: string) => {
        const told = note && `<app_note>${note}</app_note>\n`;
        note = "";
        return phones.swap(told + text);
    };
    return [...lines, { from: "me" as const, text: ask.question, note: undefined }].map((line): BetaMessageParam => {
        if (line.from === "me") return { role: "user", content: mine(line.text) };
        note = line.note ?? "";
        return { role: "assistant", content: phones.swap(line.text) };
    });
}

/** Runs one tool the model asked for. A refusal it can act on goes back as words; anything else is reported. */
async function runTool(tools: readonly HelperTool[], ctx: HelperContext, name: string, input: unknown): Promise<{ text: string; failed: boolean }> {
    const tool = tools.find((t) => t.name === name);
    if (!tool) return { text: "There is no such tool.", failed: true };
    const parsed = tool.input.safeParse(input);
    if (!parsed.success) return { text: `Wrong input: ${z.prettifyError(parsed.error)}`, failed: true };
    try {
        return { text: cut(await tool.run(ctx, parsed.data)), failed: false };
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
    let spent = 0;
    /** The reply being written: when it is stopped half way, what it read is still paid for. */
    let writing: { readonly currentMessage: BetaMessage | undefined } | null = null;
    const used: string[] = [];
    let cards = 0;
    let cameBackEmpty = false;
    const count = (reply: BetaMessage) => {
        tokens = addTokens(tokens, tokensOf(reply));
        spent += replyCostMicroUsd(tokensOf(reply), reply.model);
    };
    const end = (outcome: HelperOutcome["outcome"]): HelperOutcome => {
        if (writing?.currentMessage) count(writing.currentMessage);
        return { outcome, tokens, costMicroUsd: spent, tools: used, nothing: cameBackEmpty && cards === 0 };
    };

    try {
        const client = new Anthropic({ apiKey, baseURL: providerBaseUrls.ANTHROPIC_API_BASE_URL, maxRetries: 1, timeout: 60_000 });
        const phones = new PhoneMarks();
        const ctx: HelperContext = {
            caller,
            phones,
            playApp: ask.playApp,
            card: (card) => {
                cards++;
                emit({ type: "card", card });
            },
            nothing: () => {
                cameBackEmpty = true;
            },
        };
        const tools = await toolsFor(caller);
        const now = new Date();
        const [today, time] = baghdadTime(now.toISOString()).split(" ");
        const weekday = now.toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Baghdad" });

        const messages = conversation(ask, phones);
        let said = false;

        for (let round = 0; round < MAX_ROUNDS; round++) {
            // The last call, or one past the question's money, has to answer with what it has.
            const mustAnswer = round === MAX_ROUNDS - 1 || spent >= QUESTION_SOFT_MICRO_USD;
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
                    tool_choice: { type: mustAnswer ? "none" : "auto" },
                    // The next round reads everything up to here again, at a twentieth of the price.
                    cache_control: { type: "ephemeral" },
                    messages,
                },
                { signal },
            );
            writing = stream;
            let first = true;
            stream.on("text", (text) => {
                // Words from two rounds are two sentences.
                emit({ type: "text", text: first && said ? `\n${text}` : text });
                first = false;
                said = true;
            });
            const reply = await stream.finalMessage();
            writing = null;
            count(reply);

            if (reply.stop_reason === "refusal") {
                emit({ type: "error", error: "declined" });
                return end("declined");
            }
            if (reply.stop_reason === "end_turn") return end("answered");
            // Cut short or broken: its tool calls may be half written, so none runs.
            if (reply.stop_reason !== "tool_use") throw new Error(`Helper stopped early: ${reply.stop_reason}`);

            const content = replayable(reply.content);
            const calls = content.filter((b) => b.type === "tool_use");
            // Cards appear in the order they were asked for, so one at a time.
            const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
            for (const [i, call] of calls.entries()) {
                // The person left: nobody would see what the rest finds.
                signal.throwIfAborted();
                used.push(call.name);
                const doing = tools.find((tool) => tool.name === call.name)?.doing;
                if (doing && ask.doing) emit({ type: "doing", what: doing });
                const { text, failed } =
                    i < MAX_CALLS_PER_ROUND
                        ? await runTool(tools, ctx, call.name, call.input)
                        : { text: `Not run: at most ${MAX_CALLS_PER_ROUND} lookups at once.`, failed: true };
                results.push({ type: "tool_result", tool_use_id: call.id, content: text, is_error: failed });
            }
            messages.push({ role: "assistant", content }, { role: "user", content: results });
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
