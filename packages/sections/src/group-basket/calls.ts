import type { GroupLine, GroupState, GroupSummary } from "@scheniders/shared/group-basket";

/** apps/storefront/app/api/group-basket */
const ENDPOINT = "/api/group-basket";
/** Longer than this and a shopper on a weak connection sees that nothing came. */
const PATIENCE_MS = 10_000;

export type GroupAsk =
  | { action: "start"; name: string; items: GroupLine[]; at: number }
  | { action: "join"; code: string; name: string }
  | { action: "part"; code: string; items: GroupLine[]; at: number }
  | { action: "leave"; code: string };

export type GroupAnswer =
  | { kind: "in"; group: GroupSummary }
  | { kind: "left" }
  | { kind: "closed"; why: Exclude<GroupState, "open"> }
  | { kind: "full" }
  /** The store cannot take this as it is: asking again changes nothing. */
  | { kind: "refused" }
  /** Offline, too slow, or trouble in the store. */
  | { kind: "none" };

const has = <K extends string>(value: unknown, key: K): value is Record<K, unknown> => typeof value === "object" && value !== null && key in value;
const isGroup = (value: unknown): value is GroupSummary =>
  has(value, "code") && typeof value.code === "string" && has(value, "version") && typeof value.version === "number" && has(value, "names") && Array.isArray(value.names);

/** `leaving`: the page may be gone before the answer comes, and the browser still sends it. */
export async function askGroup(tenantId: string, ask: GroupAsk, leaving = false): Promise<GroupAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...ask, tenant_id: tenantId }),
      keepalive: leaving,
      signal: controller.signal,
    });
    if (res.status === 204) return { kind: "left" };
    if (res.status === 400) return { kind: "refused" };
    if (res.status === 422) return { kind: "full" };
    if (!res.ok && res.status !== 409) return { kind: "none" };
    const body: unknown = await res.json();
    if (res.status === 409) return { kind: "closed", why: has(body, "closed") && body.closed === "ordered" ? "ordered" : "ended" };
    return has(body, "group") && isGroup(body.group) ? { kind: "in", group: body.group } : { kind: "none" };
  } catch (error: unknown) {
    console.warn(`[group-basket] ${ask.action} got no answer`, error);
    return { kind: "none" };
  } finally {
    clearTimeout(timer);
  }
}

/** Where the basket stands now, for a page that shows it; null when nobody answered. */
export async function groupNews(tenantId: string, code: string): Promise<{ version: number; state: unknown } | null> {
  try {
    const res = await fetch(`${ENDPOINT}?${new URLSearchParams({ tenant: tenantId, code }).toString()}`, { cache: "no-store" });
    const body: unknown = res.ok ? await res.json() : null;
    return has(body, "version") && typeof body.version === "number" && has(body, "state") ? { version: body.version, state: body.state } : null;
  } catch (error: unknown) {
    console.warn("[group-basket] no news", error);
    return null;
  }
}
