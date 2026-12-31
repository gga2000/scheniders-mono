import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BUSINESS_TYPE_LABELS } from "@scheniders/shared/business-type-labels";
import { compose, deliveryOptions, parse } from "../../../supabase/functions/send-staff-push/payload";
import { newestDefinition } from "./sql-migrations.test-data";
import { TASK_TOPICS } from "./support";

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

const NUMBERS = new Set(["count", "waited_min", "amount_iqd", "opened", "solved", "rated_no", "first_reply_median_s", "tasks", "calls", "chats", "receipts", "shops"]);

/** A body of the same keys, with a value of the shape each key carries. */
function sampleOf(body: string): Record<string, unknown> {
  const sample: Record<string, unknown> = {};
  for (const [, key] of body.matchAll(/'([a-z_]+)'\s*,/g)) {
    if (key === "case_id" || key === "request_id" || key === "task_id" || key === "tenant_id") sample[key] = UUID;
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
      expect.arrayContaining(["staff_calls_ring", "staff_day_list", "staff_signup_alert", "staff_task_ring", "support_alert_late", "support_notify_staff", "support_ring_team", "support_weekly_report", "system_status_push", "topup_alert_waiting", "topup_notify_staff"]),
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

describe("a call due and the 9 AM list (round 1, 24 Dec)", () => {
  const call = { kind: "call", task_id: UUID, tenant_id: UUID, call_kind: "call_back", shop: "ساعات دجلة", topic: "renewal_price", due_time: "11:30", recipients: [STAFF] };

  it("names the time, the shop and what the call is about", () => {
    const read = parse(call);
    expect(read && compose(read)).toEqual({ title: "Call at 11:30 · ساعات دجلة", body: "Turned renewal off: the price.", url: "/my-work", tag: `call:${UUID}` });
    const setup = parse({ ...call, topic: "setup" });
    expect(setup && compose(setup).body).toBe("The shop asked for help setting up.");
    const plain = parse({ ...call, topic: "" });
    expect(plain && compose(plain).body).toBe("The shop is waiting for this call.");
  });

  it("knows every reason a shop can give for turning its renewal off", () => {
    for (const topic of TASK_TOPICS) {
      const read = parse({ ...call, topic });
      expect(read && compose(read).body, topic).not.toBe("The shop is waiting for this call.");
    }
  });

  it("opens the set-up desk for a new shop's welcome call", () => {
    const read = parse({ ...call, call_kind: "welcome_call" });
    expect(read && compose(read)).toMatchObject({ title: "New shop · ساعات دجلة", url: `/setup?shop=${UUID}` });
  });

  it("lists the day with the empty kinds left out, and keeps it half a day for a phone that is off", () => {
    const read = parse({ kind: "day", name: "Karrar", tasks: 0, calls: 1, chats: 0, receipts: 2, shops: 0, recipients: [STAFF] });
    expect(read).not.toBeNull();
    if (!read) return;
    expect(compose(read)).toEqual({ title: "Good morning Karrar: 3 things today", body: "1 call, 2 receipts", url: "/my-work", tag: "day-list" });
    expect(deliveryOptions(read)).toEqual({ TTL: 43200, urgency: "normal" });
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

describe("a new shop (the staff phone app)", () => {
  const signup = { kind: "signup", tenant_id: UUID, shop: "عطور دجلة", code: "100201", city: "بغداد", trades: ["perfume"], door: "ad", recipients: [STAFF] };

  it("names the shop, its number, what it sells, its city and its door, and opens Sign-ups", () => {
    const read = parse(signup);
    expect(read && compose(read)).toEqual({
      title: "New shop · عطور دجلة",
      body: "#100201 · Perfume · بغداد · from an ad",
      url: "/signups",
      tag: `signup:${UUID}`,
    });
    expect(read && deliveryOptions(read)).toEqual({ TTL: 86400, urgency: "high" });
  });

  it("says every trade a shop can tick, as the sign-up words it", () => {
    for (const [id, words] of Object.entries(BUSINESS_TYPE_LABELS)) {
      const read = parse({ ...signup, trades: [id], code: "", city: "", door: "" });
      expect(read && compose(read).body, id).toBe(words.en);
    }
  });

  it("still says something when the shop gave nothing, and drops one with no shop id", () => {
    const read = parse({ ...signup, shop: "", code: "", city: "", trades: [], door: "" });
    expect(read && compose(read)).toMatchObject({ title: "New shop signed up", body: "Tap to see it." });
    expect(parse({ ...signup, tenant_id: "nope" })).toBeNull();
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
