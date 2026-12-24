/** What every Supabase write answers with; only the error matters here. */
type WriteResult = { error: { message: string; code?: string } | null };

/**
 * For a write that comes after something that cannot be undone (a message
 * already sent, an order already moved), so its failure must not fail the
 * request. Answers whether the row was saved.
 *
 * supabase-js does not throw: it answers `{ error }`. A try/catch around an
 * awaited write therefore never fires, and a lost WhatsApp log or timeline
 * row left no trace. The console.error is a Sentry event
 * (sentry.server.config.ts).
 *
 * A write the rest of the request depends on is not for this helper: read its
 * error and answer 500.
 */
export async function writeOrReport(write: PromiseLike<WriteResult>, what: string): Promise<boolean> {
    const { error } = await write;
    if (!error) return true;
    console.error(`[write] ${what} not saved: ${error.message}${error.code ? ` (${error.code})` : ""}`);
    return false;
}
