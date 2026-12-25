import { env } from "@/lib/env";
import { notConfigured } from "@/lib/job-monitor";
import { allowlistIncludes, parseTenantAllowlist } from "@/lib/tenant-allowlist";

/** Whether this shop has professional photos (AI_PHOTO_TENANT_IDS). */
export const photosOn = (tenantId: string): boolean => allowlistIncludes(parseTenantAllowlist(env.AI_PHOTO_TENANT_IDS), tenantId);

export const noAi = () => notConfigured(
    "[product-photos] AI photos are on (AI_PHOTO_TENANT_IDS), but this server has nothing to open the AI with: GEMINI_API_KEY, or a Vercel token for AI_PHOTO_PROVIDER=muse",
    { error: "AI photos are not set up on this server" },
);
