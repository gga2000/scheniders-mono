import { z } from "zod";

/** What a page is counted as: its path with ids taken out, so every shop's page counts as one. */
export const pageKeySchema = z.string().regex(/^\/[a-z0-9/_[\]-]{0,79}$/);

const ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)$/i;

/**
 * "/merchants/0b6f...-..." and "/merchants/100095" both count as
 * "/merchants/[id]". Query and hash are left out, letters are lowered.
 * Null for a path that is not a page of this app.
 */
export function pageKey(pathname: string): string | null {
  const key = pathname
    .split("?")[0]
    ?.split("#")[0]
    ?.split("/")
    .map((part) => (ID.test(part) ? "[id]" : part.toLowerCase()))
    .join("/");
  if (!key) return null;
  const trimmed = key.length > 1 && key.endsWith("/") ? key.slice(0, -1) : key;
  return pageKeySchema.safeParse(trimmed).success ? trimmed : null;
}
