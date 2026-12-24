import { isConnectionFailure, resendUntilAnswered } from "@/lib/connection";
import { supabase } from "@/lib/supabase";

type UploadOptions = { contentType?: string; cacheControl?: string };

/** What storage answers when the path is already taken. */
function isAlreadyStored(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    const { statusCode, message } = error as { statusCode?: unknown; message?: unknown };
    return String(statusCode) === "409" || (typeof message === "string" && /already exists/i.test(message));
}

/**
 * Uploads a file to a path nothing else uses, sending it again while the line
 * gives no answer. Throws the storage error unchanged when it is refused.
 *
 * The path must be new for every file (a random id or the time in it): that is
 * what tells our own first try, which landed while its answer was lost, from
 * somebody else's file.
 */
export async function uploadFile(bucket: string, path: string, file: File | Blob, options: UploadOptions = {}): Promise<void> {
    let mayHaveLanded = false;
    await resendUntilAnswered(async () => {
        const { error } = await supabase.storage.from(bucket).upload(path, file, { ...options, upsert: false });
        if (!error || (mayHaveLanded && isAlreadyStored(error))) return;
        mayHaveLanded ||= isConnectionFailure(error);
        throw error;
    });
}
