import { describe, expect, it } from "vitest";
import { jobLine } from "./hourly-jobs-alert";

/*
 * Round 13 (Reliability new 3): the bell's red row for the hourly jobs. It
 * says which job, what happened and when. The shops whose pause did not lift
 * have their own rows (components/layout/bell/bell-rows.test.ts).
 */

const NOW = new Date("2026-11-17T14:40:00Z");

describe("the hourly jobs row", () => {
  it("says what happened to each job, and when, in Baghdad time", () => {
    expect(jobLine({ job: "refresh-lead-scores", problem: "failed", last_run: "2026-11-17T14:27:00Z", message: null }, NOW)).toBe(
      "The lead score refresh failed at Tue 17 Nov, 17:27.",
    );
    expect(jobLine({ job: "lift-ended-pauses", problem: "stopped", last_run: "2026-11-17T12:21:00Z", message: null }, NOW)).toBe(
      "The pause lift has not run since Tue 17 Nov, 15:21.",
    );
    expect(jobLine({ job: "lift-ended-pauses", problem: "stopped", last_run: null, message: null }, NOW)).toBe(
      "The pause lift has never run.",
    );
    expect(jobLine({ job: "refresh-lead-scores", problem: "not_scheduled", last_run: null, message: null }, NOW)).toBe(
      "The lead score refresh is not scheduled.",
    );
  });

  // R3-WH-02: any other database job is named by its pg_cron name.
  it("names any other database job by its pg_cron name", () => {
    expect(
      jobLine({ job: "promote-abandoned-carts", problem: "failed", last_run: "2026-11-17T14:39:00Z", message: "ERROR: permission denied" }, NOW),
    ).toBe("The database job promote-abandoned-carts failed at Tue 17 Nov, 17:39. It said: ERROR: permission denied");
  });

  it("names a database job with no name by its jobid", () => {
    expect(jobLine({ job: "#12", problem: "failed", last_run: "2026-11-17T14:39:00Z", message: null }, NOW)).toBe(
      "The database job with no name (jobid 12) failed at Tue 17 Nov, 17:39.",
    );
  });

  // Round 14 (Reliability new 4): the run's own words, which the route sends to every staff role.
  it("adds what a failed run said", () => {
    const failed = { job: "refresh-lead-scores", problem: "failed", last_run: "2026-11-17T14:27:00Z" } as const;
    expect(jobLine({ ...failed, message: "ERROR: division by zero" }, NOW)).toBe(
      "The lead score refresh failed at Tue 17 Nov, 17:27. It said: ERROR: division by zero",
    );
  });

  it("says it in Arabic too", () => {
    expect(jobLine({ job: "lift-ended-pauses", problem: "stopped", last_run: null, message: null }, NOW, "ar")).toMatch(/[\u0600-\u06FF]/);
    const failed = jobLine({ job: "refresh-lead-scores", problem: "failed", last_run: "2026-11-17T14:27:00Z", message: "ERROR: division by zero" }, NOW, "ar");
    // The run's own words stay as the database said them.
    expect(failed).toContain("ERROR: division by zero");
    expect(failed).not.toContain("It said");
  });
});
