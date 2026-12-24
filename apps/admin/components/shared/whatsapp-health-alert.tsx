"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { SHELL_READ, useAfterPageReads } from "@/hooks/use-after-page-reads";

const healthSchema = z.object({
  interaktEmpty: z.boolean(),
  since: z.string().nullable(),
  pausedShops: z.number().int(),
  /** Paid custom messages waiting for us to submit them in Interakt. */
  customToSubmit: z.number().int(),
});

export type WhatsAppHealth = z.infer<typeof healthSchema>;

/** Is the platform's Interakt wallet empty? Every shop sends through it. */
export function useWhatsAppHealth() {
  return useQuery({
    queryKey: ["admin", "whatsapp-health"],
    meta: SHELL_READ,
    enabled: useAfterPageReads(),
    queryFn: async () => {
      const res = await adminFetch("/api/whatsapp-health");
      if (!res.ok) throw new Error(`WhatsApp health failed: ${res.status}`);
      return healthSchema.parse(await res.json());
    },
    refetchInterval: 60_000,
  });
}
