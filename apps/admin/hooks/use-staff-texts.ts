"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure } from "@/lib/load-failure";
import { staffTextRowsSchema, type StaffTextOverrides } from "@/lib/staff-texts";

export const STAFF_TEXTS_KEY = ["admin", "staff-texts"] as const;

/**
 * The WhatsApp texts Ali changed, by key. Until they are read, or when the
 * read fails, every button sends its built-in text: a message is never held
 * back for a missing wording.
 */
export function useStaffTexts() {
  const read = useQuery({
    queryKey: STAFF_TEXTS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/staff-texts"), "the WhatsApp texts");
      return z.object({ texts: staffTextRowsSchema }).parse(await res.json()).texts;
    },
    staleTime: 5 * 60_000,
  });
  const overrides = useMemo<StaffTextOverrides>(
    () => Object.fromEntries((read.data ?? []).map((row) => [row.key, row.body])),
    [read.data],
  );
  return { overrides, read };
}
