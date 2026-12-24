import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { togetherFetch } from "@/lib/together";

/** Our own small status reads travel with the page's other reads. */
const sendTogether = togetherFetch("");

/** Thrown when there is no signed-in session to call our API with. */
export class SignedOutError extends Error {
    constructor() {
        super("signed_out");
        this.name = "SignedOutError";
    }
}

/**
 * The access token, or undefined when signed out. An expired token that could
 * not be renewed because the server did not answer is neither: that throws the
 * connection error, so nobody is told "signed out" for a dropped line.
 */
async function sessionToken(): Promise<string | undefined> {
    const { data, error } = await supabase.auth.getSession();
    if (error && isAuthRetryableFetchError(error)) throw error;
    return data.session?.access_token;
}

async function currentToken(): Promise<string> {
    // getSession refreshes a session whose access token has expired, so this
    // is a usable token even right after the laptop wakes from sleep.
    const token = await sessionToken();
    if (!token) throw new SignedOutError();
    return token;
}

/**
 * The signed-in user's access token for a server action, read at call time.
 * The token in React state has expired right after a laptop wakes, so an
 * action called with it answered "Unauthorized" until the client refreshed
 * (audit R2 N4). Empty when signed out, which the action refuses as before.
 */
export async function freshAccessToken(): Promise<string> {
    return (await sessionToken()) ?? "";
}

/**
 * fetch() for our own /api routes, signed in as the current user.
 *
 * Hooks used to send `session.access_token` captured from React state. After
 * device sleep that token has expired, and the refetch on window focus fires
 * before the client refreshes it: Vercel logged 51 such 401s from 9 merchants
 * in one week, and screens showed nothing (an empty Prime desk, auto-send
 * shown OFF while ON). This reads the token at call time, and on a 401
 * refreshes once and retries once. Any Authorization header in `init` is
 * replaced.
 */
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
    const send = (token: string) => {
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        return sendTogether(input, { ...init, headers });
    };
    const response = await send(await currentToken());
    if (response.status !== 401) return response;
    const { data, error } = await supabase.auth.refreshSession();
    const fresh = data.session?.access_token;
    if (error || !fresh) return response;
    return send(fresh);
}

/** The `{ success, data | error }` reply our /api routes send. */
export type ApiReply<T, Extra extends object = object> =
    | ({ success: true; data: T } & Extra)
    | { success: false; error?: string };

/** Thrown when one of our /api routes answered with something that is not JSON. */
export class ApiUnavailableError extends Error {
    constructor(readonly status: number) {
        super(`The server did not answer properly (HTTP ${status}). Check before trying again: the change may already be saved.`);
        this.name = "ApiUnavailableError";
    }
}

/**
 * Parses a reply from one of our /api routes. A Vercel timeout or gateway
 * error comes back as an HTML or text page, and a bare `res.json()` turned
 * that into "Unexpected token 'A'..." in a toast (audit R2 N6). This throws a
 * plain-words ApiUnavailableError instead.
 */
export async function readApiJson<T = unknown>(res: Response): Promise<T> {
    const text = await res.text();
    try {
        return JSON.parse(text) as T;
    } catch {
        throw new ApiUnavailableError(res.status);
    }
}
