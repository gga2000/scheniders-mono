import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  // The merchant app's address (https://schenidersapp.xyz today). The demo
  // store's "open" link signs in there. Server-only.
  PLATFORM_URL: z.string().url().optional(),
  // The bearer token Vercel's scheduler sends to /api/cron/* (lib/cron-auth.ts).
  // Server-only. Unset, every scheduled check refuses to run and says so.
  CRON_SECRET: z.string().optional(),
  // Reads the shops' transfer receipts (lib/receipt-reader.ts). Server-only.
  // Unset, nothing is read and staff check every receipt themselves.
  ANTHROPIC_API_KEY: z.string().optional(),
});

function getEnv() {
  // During build/SSG, env vars may not be available
  const raw = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    PLATFORM_URL: process.env.PLATFORM_URL?.trim() || undefined,
    CRON_SECRET: process.env.CRON_SECRET?.trim() || undefined,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY?.trim() || undefined,
  };

  // Only validate at runtime (not during build)
  if (raw.NEXT_PUBLIC_SUPABASE_URL && raw.SUPABASE_SERVICE_ROLE_KEY) {
    return envSchema.parse(raw);
  }

  // Return raw values without validation during build
  return raw as z.infer<typeof envSchema>;
}

export const env = getEnv();
