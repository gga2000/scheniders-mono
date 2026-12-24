import { z } from "zod";
import { authedFetch, readApiJson } from "@/lib/authed-fetch";
// Types only: the reads themselves stay out of the browser's bundle.
import type { SideReadData, SideReadName } from "@/lib/side-reads";

/**
 * How long the first read waits for others to join its request. The reads
 * around a page start in the same render or two, a few milliseconds apart.
 */
export const JOIN_MS = 20;

const replySchema = z.object({
    /** The shop the server answered for: the caller's current one. */
    tenantId: z.string(),
    answers: z.record(z.string(), z.discriminatedUnion("ok", [
        z.object({ ok: z.literal(true), data: z.unknown() }),
        z.object({ ok: z.literal(false), error: z.string() }),
    ])),
});

type Reply = z.infer<typeof replySchema>;

interface Group {
    names: Set<SideReadName>;
    reply: Promise<Reply>;
}

/** The request still taking names, per shop. */
const open = new Map<string, Group>();

async function send(names: ReadonlySet<SideReadName>): Promise<Reply> {
    const res = await authedFetch(`/api/reads?names=${[...names].sort().join(",")}`);
    if (!res.ok) throw new Error(`Side reads failed: ${res.status}`);
    return replySchema.parse(await readApiJson(res));
}

function groupFor(tenantId: string): Group {
    const current = open.get(tenantId);
    if (current) return current;
    const names = new Set<SideReadName>();
    const reply = new Promise<void>((resolve) => setTimeout(resolve, JOIN_MS)).then(() => {
        open.delete(tenantId);
        return send(names);
    });
    const group = { names, reply };
    open.set(tenantId, group);
    return group;
}

/**
 * One of the small reads around a page (lib/side-reads.ts), sent together with
 * the others asked for in the same moment. One that fails throws for its own
 * caller only.
 */
export async function sideRead<N extends SideReadName>(name: N, tenantId: string): Promise<SideReadData<N>> {
    const group = groupFor(tenantId);
    group.names.add(name);
    const { tenantId: answeredFor, answers } = await group.reply;
    // Another tab moved this person to another shop: its rows are not this shop's.
    if (answeredFor !== tenantId) throw new Error("Side reads answered for another shop");
    const answer = answers[name];
    if (!answer) throw new Error(`Side read ${name} was not answered`);
    if (!answer.ok) throw new Error(`Side read ${name} failed: ${answer.error}`);
    // Our own route ran SIDE_READS[name] for this value.
    return answer.data as SideReadData<N>;
}
