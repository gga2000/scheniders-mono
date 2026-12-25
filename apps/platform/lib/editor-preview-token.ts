import { resolvePreviewTokenSecret, signPreviewToken } from "@scheniders/shared/preview-token";
import { DEV_PREVIEW_TOKEN } from "@/lib/editor-shell-utils";

/** How long one pass opens the preview. The editor renews it while it stays
 *  open (hooks/use-preview-token.ts). */
const PREVIEW_TOKEN_TTL_SECONDS = 60 * 60;

/** The pass that opens one shop's unpublished pages in the editor's preview.
 *  Server only: the browser sees the pass, never the key it is signed with.
 *  With no key at all (a developer running just the platform) it is the dev
 *  pass, which the storefront takes only when it has no key either and
 *  NODE_ENV !== "production". */
export function editorPreviewToken(tenantId: string): string {
    const secret = resolvePreviewTokenSecret();
    return secret ? signPreviewToken({ tenant_id: tenantId }, secret, PREVIEW_TOKEN_TTL_SECONDS) : DEV_PREVIEW_TOKEN;
}
