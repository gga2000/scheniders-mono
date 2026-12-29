// Which store an editor preview is of, and whether it is opened at that
// store's own address. Shared by the preview page and the reads its canvas
// makes afterwards.

import { headers } from "next/headers";
import { isLocalHost, storeKeyFromHost } from "@/lib/store-host";
import { getTenantByCustomDomainForPreview, getTenantForPreview } from "@/lib/tenant";
import type { Tenant } from "@/lib/types";

/** The store behind a preview path's key (its slug, or `__domain__<host>`),
 *  read with its draft so the editor can show unpublished changes. */
export async function resolvePreviewTenant(key: string): Promise<Tenant | null> {
  if (key.startsWith("__domain__")) {
    return getTenantByCustomDomainForPreview(key.replace("__domain__", ""));
  }
  return getTenantForPreview(key);
}

/**
 * Whether this address is the previewed store's own. A preview token opens
 * its shop's draft anywhere the path is typed, and a draft can carry custom
 * code, so on another shop's address it would run beside that shop's
 * shoppers. Ids are compared, not keys: the editor names the slug in the path
 * on a custom domain too. Local development serves every store on localhost.
 */
export async function isOwnAddress(tenantId: string): Promise<boolean> {
  const host = (await headers()).get("host") ?? "";
  if (isLocalHost(host)) return true;
  const key = storeKeyFromHost(host);
  if (!key) return false;
  return (await resolvePreviewTenant(key))?.id === tenantId;
}
