"use client";

import { useCallback, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery, shouldRetryLoad } from "@/lib/load-failure";
import {
  ALL_STORES_POLL_MS,
  ORDERS_PAGE,
  customerDetailSchema,
  customersPageSchema,
  customersSummarySchema,
  ordersPageSchema,
  revealSchema,
  storeShopsSchema,
  stripSchema,
  type CustomerSegment,
  type CustomerSort,
  type OrderChip,
  type StoresRange,
  type StreamOrder,
} from "@/lib/all-stores";
import { appendOlder, streamView, takeFresh } from "@/lib/order-stream";
import { failureOf, sendJson } from "@/lib/send-json";

/*
 * The All orders and All customers pages' reads and writes (build plan
 * package 5). Every read is super admins only; the pages say so when a
 * login cannot open them.
 */

const ROOT = ["all-stores"] as const;

export interface OrderFilters {
  shop: string | null;
  gov: string | null;
  group: OrderChip | null;
  q: string;
  range: StoresRange;
}

function ordersQueryString(f: OrderFilters, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams();
  if (f.shop) params.set("shop", f.shop);
  if (f.gov) params.set("gov", f.gov);
  if (f.group) params.set("group", f.group);
  if (f.q.trim()) params.set("q", f.q.trim());
  params.set("range", f.range);
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  return params.toString();
}

async function read<T>(url: string, what: string, schema: z.ZodType<T>): Promise<T> {
  const res = okOrLoadFailure(await adminFetch(url), what);
  return schema.parse(await res.json());
}

export function useStoreShops() {
  return useQuery({
    queryKey: [...ROOT, "shops"],
    queryFn: () => read("/api/all-stores/shops", "the shops", z.object({ shops: storeShopsSchema })).then((r) => r.shops),
    staleTime: 5 * 60_000,
    retry: shouldRetryLoad,
  });
}

export function useOrdersStrip(f: Pick<OrderFilters, "shop" | "gov" | "range">) {
  return useQuery({
    queryKey: [...ROOT, "strip", f.shop, f.gov, f.range],
    queryFn: () =>
      read(`/api/all-stores/strip?${ordersQueryString({ ...f, group: null, q: "" })}`, "the numbers", stripSchema),
    refetchInterval: pollEvery(ALL_STORES_POLL_MS),
    placeholderData: keepPreviousData,
    retry: shouldRetryLoad,
  });
}

/** The person's own list for one set of filters: what they took in, and whether older orders wait below. */
interface Shown {
  key: string;
  orders: StreamOrder[];
  hasMore: boolean;
  /** Orders that just arrived, for their one slide in. */
  arrived: ReadonlySet<string>;
}

/**
 * The stream: the newest page read every 15 seconds, the person's own list
 * that never jumps, the orders waiting under "N new since you looked", and
 * older pages on request.
 */
export function useOrderStream(f: OrderFilters) {
  const key = ordersQueryString(f);
  const head = useQuery({
    queryKey: [...ROOT, "orders", key],
    queryFn: () => read(`/api/all-stores/orders?${key}`, "the orders", ordersPageSchema),
    refetchInterval: pollEvery(ALL_STORES_POLL_MS),
    retry: shouldRetryLoad,
  });

  const [shown, setShown] = useState<Shown | null>(null);
  const [older, setOlder] = useState<{ key: string; loading: boolean; failed: boolean }>({
    key,
    loading: false,
    failed: false,
  });

  // A new set of filters starts its own list from the newest page, once it is read.
  let current = shown;
  if (head.data && (!shown || shown.key !== key)) {
    current = { key, orders: head.data.orders, hasMore: head.data.has_more, arrived: new Set() };
    setShown(current);
  }
  const mine = current && current.key === key ? current : null;
  const view = mine && head.data ? streamView(mine.orders, head.data.orders) : null;

  const showFresh = useCallback(() => {
    if (!head.data) return;
    const page = head.data;
    setShown((prev) => {
      if (!prev || prev.key !== key) return prev;
      const next = takeFresh(prev.orders, page.orders);
      const before = new Set(prev.orders.map((o) => o.id));
      const arrived = new Set(next.filter((o) => !before.has(o.id)).map((o) => o.id));
      const restarted = next[0]?.id === page.orders[0]?.id && next.length === page.orders.length && !before.has(next[0]?.id ?? "");
      return { key, orders: next, hasMore: restarted ? page.has_more : prev.hasMore, arrived };
    });
  }, [head.data, key]);

  const loadOlder = useCallback(async () => {
    const last = mine?.orders.at(-1);
    if (!last) return;
    setOlder({ key, loading: true, failed: false });
    try {
      const page = await read(
        `/api/all-stores/orders?${ordersQueryString(f, { before_at: last.at, before_id: last.id, limit: String(ORDERS_PAGE) })}`,
        "older orders",
        ordersPageSchema,
      );
      setShown((prev) =>
        prev && prev.key === key
          ? { ...prev, orders: appendOlder(prev.orders, page.orders), hasMore: page.has_more, arrived: new Set() }
          : prev,
      );
      setOlder({ key, loading: false, failed: false });
    } catch {
      // The button says it failed and can be pressed again; the list stays as it was.
      setOlder({ key, loading: false, failed: true });
    }
  }, [f, key, mine]);

  return {
    head,
    orders: view?.list ?? null,
    fresh: view?.fresh ?? [],
    gap: view?.gap ?? false,
    arrived: mine?.arrived ?? new Set<string>(),
    hasMore: mine?.hasMore ?? false,
    olderLoading: older.key === key && older.loading,
    olderFailed: older.key === key && older.failed,
    showFresh,
    loadOlder,
  };
}

/* ---------- Customers ---------- */

export interface CustomerFilters {
  q: string;
  gov: string | null;
  shop: string | null;
  segment: CustomerSegment | null;
  sort: CustomerSort;
  dir: "asc" | "desc";
}

export function useCustomersSummary() {
  return useQuery({
    queryKey: [...ROOT, "customers-summary"],
    queryFn: () => read("/api/all-stores/customers/summary", "the numbers", customersSummarySchema),
    refetchInterval: pollEvery(5 * 60_000),
    retry: shouldRetryLoad,
  });
}

export function useCustomersPage(f: CustomerFilters, offset: number) {
  const params = new URLSearchParams();
  if (f.q.trim()) params.set("q", f.q.trim());
  if (f.gov) params.set("gov", f.gov);
  if (f.shop) params.set("shop", f.shop);
  if (f.segment) params.set("segment", f.segment);
  params.set("sort", f.sort);
  params.set("dir", f.dir);
  params.set("offset", String(offset));
  const qs = params.toString();
  return useQuery({
    queryKey: [...ROOT, "customers", qs],
    queryFn: () => read(`/api/all-stores/customers?${qs}`, "the customers", customersPageSchema),
    placeholderData: keepPreviousData,
    retry: shouldRetryLoad,
  });
}

/** The people a "Same person" search finds: once two or more letters are typed. */
export function useCustomerSearch(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: [...ROOT, "customer-search", query],
    queryFn: () =>
      read(`/api/all-stores/customers?${new URLSearchParams({ q: query, sort: "orders", dir: "desc", offset: "0" })}`, "the customers", customersPageSchema),
    enabled: query.length >= 2,
    retry: shouldRetryLoad,
  });
}

export function useCustomer(key: string | null) {
  return useQuery({
    queryKey: [...ROOT, "customer", key],
    queryFn: () => read(`/api/all-stores/customers/${key}`, "the customer", customerDetailSchema),
    enabled: key !== null,
    retry: shouldRetryLoad,
  });
}

async function write(url: string, method: "POST" | "DELETE", body: unknown = {}): Promise<unknown> {
  const answer = await sendJson(url, body, method);
  if (!answer.ok) throw failureOf(answer.status, answer.data);
  return answer.data;
}

/** "Show number": the full numbers of one person or one order, logged by the database. */
export function useRevealPhone() {
  return useMutation({
    mutationFn: async (target: { key: string } | { order_id: string }) =>
      revealSchema.parse(await write("/api/all-stores/reveal", "POST", target)).phones,
  });
}

/** After a join or a split, every list and window reads again: people merged or came apart. */
function useRereadCustomers() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ROOT });
}

export function useSamePerson() {
  const reread = useRereadCustomers();
  return useMutation({
    mutationFn: async (pair: { a: string; b: string }) =>
      z.object({ link: z.string(), key: z.string().nullable() }).parse(await write("/api/all-stores/customers/same-person", "POST", pair)),
    onSuccess: reread,
  });
}

export function useUndoSamePerson() {
  const reread = useRereadCustomers();
  return useMutation({
    mutationFn: async (linkId: string) => write(`/api/all-stores/customers/links/${linkId}`, "DELETE"),
    onSuccess: reread,
  });
}
