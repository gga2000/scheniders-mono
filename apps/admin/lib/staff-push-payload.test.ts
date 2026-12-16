import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { compose, deliveryOptions, parse } from "../../../supabase/functions/send-staff-push/payload";
import { newestDefinition } from "./sql-migrations.test-data";

/*
 * Staff phone alerts (send-staff-push). The database posts the body and the
 * edge function words it: a kind the function does not read is dropped with
 * no push, while the database marks it sent (money desk q6 shipped a
 * 'receipt' push before the function knew it). Every body the migrations post
 * must be one the function reads as its own kind.
 */

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../packages/supabase/migrations");
const UUID = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";
const STAFF = "aaaaaaaa-0000-4000-8000-000000000002";

/** The functions whose newest definition posts to the staff push function. */
function staffPushSenders(): string[] {
  const names = new Set<string>();
  for (const file of readdirSync(MIGRATIONS_DIR).filter((name) => /^\d{14}_.*\.sql$/.test(name))) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    if (!sql.includes("staff_function_url")) continue;
    for (const match of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(\w+)\s*\(/gi)) names.add(match[1]);
  }
  return [...names].filter((fn) => newestDefinition(fn).includes("staff_function_url")).sort();
}

/** Each jsonb_build_object(...) posted as a body, from `body := jsonb_build_object(` to its closing bracket. */
function postedBodies(definition: string): string[] {
  const bodies: string[] = [];
  for (const match of definition.matchAll(/body\s*:=\s*jsonb_build_object\(/g)) {
    let depth = 1;
    let at = match.index + match[0].length;
    while (depth > 0 && at < definition.length) {
      if (definition[at] === "(") depth += 1;
      if (definition[at] === ")") depth -= 1;
      at += 1;
    }
    bodies.push(definition.slice(match.index, at));
  }
  return bodies;
}

const NUMBERS = new Set(["count", "waited_min", "amount_iqd", "opened", "solved", "rated_no", "first_reply_median_s"]);

/** A body of the same keys, with a value of the shape each key carries. */
function sampleOf(body: string): Record<string, unknown> {
  const sample: Record<string, unknown> = {};
  for (const [, key] of body.matchAll(/'([a-z_]+)'\s*,/g)) {
    if (key === "case_id" || key === "request_id" || key === "task_id") sample[key] = UUID;
    else if (key === "recipients") sample[key] = [STAFF];
    else if (NUMBERS.has(key)) sample[key] = 3;
    else sample[key] = "qi_card";
  }
  const kind = /'kind'\s*,\s*'(\w+)'/.exec(body)?.[1];
  if (kind) sample.kind = kind;
  else delete sample.kind;
  return sample;
}

describe("every push the database sends, the edge function reads", () => {
  const senders = staffPushSenders();

  it("finds the senders: support messages, late replies, the weekly report, receipts and the system status", () => {
    expect(senders).toEqual(
      expect.arrayContaining(["admin_staff_task_add", "support_alert_late", "support_weekly_report", "system_status_push", "topup_alert_waiting", "topup_notify_staff"]),
    );
  });

  it.each(senders)("%s posts a body the function reads as its own kind, for its recipients", (fn) => {
    const bodies = postedBodies(newestDefinition(fn));
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      const sample = sampleOf(body);
      const read = parse(sample);
      expect(read, `${fn} posts ${JSON.stringify(sample)}`).not.toBeNull();
      expect(read?.kind).toBe(typeof sample.kind === "string" ? sample.kind : "new");
      expect(read?.recipients).toEqual([STAFF]);
    }
  });
});

describe("a receipt push (money desk q6)", () => {
  const receipt = { kind: "receipt", request_id: UUID, count: 1, shop: "بيت الأناقة", amount_iqd: 25000, method: "qi_card", recipients: [STAFF] };

  it("names the shop, the amount and how it was paid, and opens Payments", () => {
    const read = parse(receipt);
    expect(read).not.toBeNull();
    if (!read) return;
    expect(compose(read)).toEqual({
      title: "New receipt · بيت الأناقة",
      body: "25,000 IQD by Qi Card",
      url: "/payments",
      tag: `receipt:${UUID}`,
    });
    expect(deliveryOptions(read)).toEqual({ TTL: 3600, urgency: "high" });
  });

  it("sums up the receipts no phone heard about, named by the oldest", () => {
    const read = parse({ ...receipt, count: 3, method: "zain_cash", amount_iqd: 50000, shop: "" });
    expect(read && compose(read)).toEqual({
      title: "3 receipts waiting",
      body: "Oldest: 50,000 IQD by Zain Cash",
      url: "/payments",
      tag: "receipts-waiting",
    });
  });

  it("drops a receipt push with no receipt id", () => {
    expect(parse({ ...receipt, request_id: "nope" })).toBeNull();
  });

  it("still reads a support message with no kind as a new message", () => {
    const read = parse({ case_id: UUID, shop: "Kut", sender: "Ali", preview: "Hi", recipients: [STAFF] });
    expect(read && compose(read)).toMatchObject({ title: "Support · Kut", url: `/support?case=${UUID}`, tag: `support:${UUID}` });
  });
});

describe("a system status push", () => {
  const status = { kind: "status", title: "Prime courier link is not working", body: "Prime refuses our login", tag: "status-prime", recipients: [STAFF] };

  it("shows the database's words and opens the status page, one notification per part", () => {
    const read = parse(status);
    expect(read && compose(read)).toEqual({
      title: "Prime courier link is not working",
      body: "Prime refuses our login",
      url: "/status",
      tag: "status-prime",
    });
    expect(read && deliveryOptions(read)).toEqual({ TTL: 3600, urgency: "high" });
  });

  it("lets the morning brief wait half a day for a phone that is off", () => {
    const read = parse({ ...status, title: "Good morning", tag: "morning-brief" });
    expect(read && deliveryOptions(read)).toEqual({ TTL: 43200, urgency: "normal" });
  });

  it("drops a status push with no title and keeps a strange tag from naming the notification", () => {
    expect(parse({ ...status, title: "  " })).toBeNull();
    expect(parse({ ...status, tag: "<b>x</b>" })).toMatchObject({ tag: "status" });
  });
});

describe("a task push (My work, tasks from Ali)", () => {
  const task = { kind: "task", task_id: UUID, title: "Call Rose perfumes", from: "Ali", recipients: [STAFF] };

  it("says who gave it and what it is, and opens My work, one notification per task", () => {
    const read = parse(task);
    expect(read && compose(read)).toEqual({
      title: "New task from Ali",
      body: "Call Rose perfumes",
      url: "/my-work",
      tag: `task:${UUID}`,
    });
    expect(read && deliveryOptions(read)).toEqual({ TTL: 3600, urgency: "high" });
  });

  it("drops a task push with no task id or no words", () => {
    expect(parse({ ...task, task_id: "nope" })).toBeNull();
    expect(parse({ ...task, title: " " })).toBeNull();
  });
});
