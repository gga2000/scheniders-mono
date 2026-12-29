import type { z } from "zod";
import type { McpCaller } from "@/lib/mcp/caller";
import type { HelperCard, HelperWork } from "@/lib/helper/protocol";
import type { PhoneMarks } from "@/lib/helper/phones";

export type HelperContext = {
    caller: McpCaller;
    phones: PhoneMarks;
    playApp: boolean;
    /** Draws a card under the answer. */
    card: (card: HelperCard) => void;
    /** What they asked for is not there. With no card in the answer, Bimo's face says so. */
    nothing: () => void;
};

/** One thing the model may ask our server to do. What `run` returns goes to the model. */
export type HelperTool<S extends z.ZodObject = z.ZodObject> = {
    name: string;
    /** What Bimo turns into while it runs. */
    doing: HelperWork;
    description: string;
    input: S;
    run: (ctx: HelperContext, input: z.output<S>) => Promise<string>;
};

/** Typed where it is written, plain where it is listed; the input is parsed on the way in. */
export function defineHelperTool<S extends z.ZodObject>(def: HelperTool<S>): HelperTool {
    return { ...def, run: (ctx, input) => def.run(ctx, def.input.parse(input)) };
}
