import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { SIGN_IN_ANSWER_MARGIN_MS, SIGN_IN_NUMBER_MAX, SIGN_IN_NUMBER_MIN, computerSignInState } from "@/lib/computer-sign-in";
import { COMPUTER_SIGN_INS, NO_STORE, readComputerSignIn, spendLimits } from "@/lib/computer-sign-in-server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// A person scans a few codes at most; the cap stops anyone walking ids.
const USER_LIMIT = 30;
const WINDOW_SECONDS = 10 * 60;

const idSchema = z.uuid();
// Yes carries the number the person picked; a yes without one is refused.
const answerSchema = z.discriminatedUnion("answer", [
    z.object({ answer: z.literal("yes"), number: z.number().int().min(SIGN_IN_NUMBER_MIN).max(SIGN_IN_NUMBER_MAX) }),
    z.object({ answer: z.literal("no") }),
]);

type Params = { params: Promise<{ id: string }> };

const gone = () => NextResponse.json({ success: false, code: "expired" }, { status: 410, headers: NO_STORE });

const answered = (answer: "yes" | "no" | "wrong_number") => NextResponse.json({ success: true, data: { answer } }, { headers: NO_STORE });

/**
 * GET /api/auth/computer-sign-in/<id> (signed-in phone): what the phone shows
 * before the person answers: the computer's browser, system, city and
 * country, the three numbers to pick from, and whether the code can still be
 * answered. Which number the computer shows is never part of it, and the
 * choices come smallest first, so nothing here tells them apart. A code made
 * without a number (before number match) cannot be answered.
 */
async function handleGET(request: NextRequest, { params }: Params): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const id = idSchema.safeParse((await params).id);
    if (!id.success) return gone();

    const limited = await spendLimits([[`computer-sign-in:look:${caller.userId}`, USER_LIMIT]], WINDOW_SECONDS, "computer-sign-in-look-rate-limit");
    if (limited) return limited;

    const row = await readComputerSignIn(createSupabaseServiceClient(), id.data);
    if (!row || !row.match_choices) return gone();
    return NextResponse.json(
        {
            success: true,
            data: {
                browser: row.browser,
                os: row.os,
                country: row.country,
                city: row.city,
                choices: [...row.match_choices].sort((a, b) => a - b),
                created_at: row.created_at,
                // Seen from the phone: a code in its last seconds can no longer be answered.
                state: computerSignInState(row, Date.now() + SIGN_IN_ANSWER_MARGIN_MS),
            },
        },
        { headers: NO_STORE },
    );
}

/**
 * POST /api/auth/computer-sign-in/<id> { answer: "yes", number } | { answer:
 * "no" } (signed-in phone): the person's answer. Yes with the computer's
 * number names them on the request, so the waiting computer is signed in as
 * them. Yes with any other number closes the code for good (answer
 * "wrong_number"): whoever sent the link gets no second guess. Only a code
 * still on screen, not yet answered and not in its last seconds
 * (SIGN_IN_ANSWER_MARGIN_MS) can be answered. A look-only support view is
 * refused (it may not write), so it can never hand its sign-in to a computer.
 */
async function handlePOST(request: NextRequest, { params }: Params): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const id = idSchema.safeParse((await params).id);
    if (!id.success) return gone();
    const body = answerSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ success: false, code: "invalid" }, { status: 400 });

    const limited = await spendLimits([[`computer-sign-in:answer:${caller.userId}`, USER_LIMIT]], WINDOW_SECONDS, "computer-sign-in-answer-rate-limit");
    if (limited) return limited;

    const now = Date.now();
    const at = new Date(now).toISOString();
    const openUntil = new Date(now + SIGN_IN_ANSWER_MARGIN_MS).toISOString();
    const admin = createSupabaseServiceClient();

    if (body.data.answer === "no") {
        const { data, error } = await admin
            .from(COMPUTER_SIGN_INS)
            .update({ declined_at: at, decline_reason: "no" })
            .eq("id", id.data)
            .is("approved_at", null)
            .is("declined_at", null)
            .gt("expires_at", openUntil)
            .select("id")
            .maybeSingle();
        if (error) throw new Error(`computer_sign_ins answer failed: ${error.message}`);
        return data ? answered("no") : gone();
    }

    // The number is compared by the UPDATE itself, so the right one never
    // leaves the database and two answers at once cannot both win. The pick
    // is kept too: the table refuses an approval whose pick is not the
    // computer's number, whatever code sends it.
    const picked = body.data.number;
    const { data: approved, error: approveError } = await admin
        .from(COMPUTER_SIGN_INS)
        .update({ approved_user_id: caller.userId, approved_at: at, answered_number: picked })
        .eq("id", id.data)
        .eq("match_number", picked)
        .is("approved_at", null)
        .is("declined_at", null)
        .gt("expires_at", openUntil)
        .select("id")
        .maybeSingle();
    if (approveError) throw new Error(`computer_sign_ins answer failed: ${approveError.message}`);
    if (approved) return answered("yes");

    // Not approved: the code is closed or about to run out, or the number is
    // not the computer's. An open code with the wrong number is closed now.
    const { data: declined, error: declineError } = await admin
        .from(COMPUTER_SIGN_INS)
        .update({ declined_at: at, decline_reason: "wrong_number", answered_number: picked })
        .eq("id", id.data)
        .neq("match_number", picked)
        .is("approved_at", null)
        .is("declined_at", null)
        .gt("expires_at", openUntil)
        .select("id")
        .maybeSingle();
    if (declineError) throw new Error(`computer_sign_ins wrong-number close failed: ${declineError.message}`);
    return declined ? answered("wrong_number") : gone();
}

export const GET = withFailureReport("api/auth/computer-sign-in/[id] GET", handleGET);
export const POST = withFailureReport("api/auth/computer-sign-in/[id] POST", handlePOST);
