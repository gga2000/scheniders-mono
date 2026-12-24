"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import type { ConsoleLang } from "@/lib/console-lang";
import { formatDayTime } from "@/lib/format";
import { jobLabel, jobProblemSchema, type JobProblem } from "@/lib/hourly-jobs";
import { SHELL_READ, useAfterPageReads } from "@/hooks/use-after-page-reads";

const checkSchema = z.object({
  pausesNotLifted: z.array(z.object({ tenant_id: z.string(), business_name: z.string().nullable(), paused_until: z.string() })),
  jobs: z.array(jobProblemSchema),
});
export type HourlyJobsCheck = z.infer<typeof checkSchema>;

/** What the hourly jobs left undone (/api/hourly-jobs); checked every 10 minutes. */
export function useHourlyJobs() {
  return useQuery({
    queryKey: ["admin", "hourly-jobs"],
    meta: SHELL_READ,
    enabled: useAfterPageReads(),
    queryFn: async () => {
      const res = await adminFetch("/api/hourly-jobs");
      if (!res.ok) throw new Error(`Hourly jobs check failed: ${res.status}`);
      return checkSchema.parse(await res.json());
    },
    refetchInterval: 10 * 60_000,
  });
}

/** One line per job in trouble: what happened, when it last ran, and what a failed run said (every staff role). */
export function jobLine({ job, problem, last_run, message }: JobProblem, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const name = jobLabel(job, lang);
  const ar = lang === "ar";
  if (problem === "not_scheduled") return ar ? `${name} ما مجدولة.` : `${name} is not scheduled.`;
  if (!last_run) return ar ? `${name} ما اشتغلت ولا مرة.` : `${name} has never run.`;
  const when = formatDayTime(last_run, now, lang);
  if (problem !== "failed") return ar ? `${name} ما اشتغلت من ${when}.` : `${name} has not run since ${when}.`;
  const failed = ar ? `${name} فشلت ${when}.` : `${name} failed at ${when}.`;
  if (!message) return failed;
  return ar ? `${failed} كالت: ${message}` : `${failed} It said: ${message}`;
}
