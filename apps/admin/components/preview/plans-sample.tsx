"use client";

import { useMemo, useState } from "react";
import { PLAN_FEATURES } from "@scheniders/shared/plan-features";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { PlansView, type PlanActions } from "@/components/plans/plans-view";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import type { ApplyAnswer, ChangeEffect, EditablePlan, PendingChange, PlanBoard } from "@/lib/plan-control";

const DAY = 86_400_000;
const SHOPS: Record<EditablePlan, number> = { starter: 6, growth: 14, professional: 2 };

/**
 * Invented numbers for «Plans and prices» on the Previews page: 22 shops on
 * three plans, two shops trying a Business tool, two changes in the log, and
 * the side card open on the Team price going from 25,000 to 29,000.
 */
export function samplePlanBoard(nowMs: number): PlanBoard {
  const at = (days: number) => new Date(nowMs + days * DAY).toISOString();
  return {
    version: 2,
    read_at: at(0),
    plans: [
      { plan: "starter", base_price_iqd: 9000, order_price_iqd: 55, max_team_members: 1, max_products: 50, monthly_screenshot_reads: 10, monthly_prime_statements: 4, recommended: false, shops: 6, paying: 4, trial: 0, tools_for: 6, fee_until_renewal: 0 },
      { plan: "growth", base_price_iqd: 25000, order_price_iqd: 55, max_team_members: 3, max_products: -1, monthly_screenshot_reads: null, monthly_prime_statements: null, recommended: true, shops: 14, paying: 9, trial: 5, tools_for: 19, fee_until_renewal: 0 },
      { plan: "professional", base_price_iqd: 89000, order_price_iqd: 40, max_team_members: 8, max_products: -1, monthly_screenshot_reads: null, monthly_prime_statements: null, recommended: false, shops: 2, paying: 2, trial: 0, tools_for: 2, fee_until_renewal: 0 },
    ],
    features: Object.entries(PLAN_FEATURES).map(([key, min]) => ({
      key,
      min_plan: min,
      overrides:
        key === "price.tests"
          ? [
              { id: "o1", tenant_id: "t1", display_id: 100230, business_name: "Layla Perfumes", plan: "growth", on: true, starts_at: at(-3), ends_at: at(11), note: null, created_at: at(-3) },
              { id: "o2", tenant_id: "t2", display_id: 100231, business_name: "Dijla Gifts", plan: "growth", on: true, starts_at: at(-1), ends_at: at(13), note: null, created_at: at(-1) },
            ]
          : [],
    })),
    history: [
      {
        id: 2,
        actor_name: "Ali",
        reason: "Offers sell well on Team, keep them there",
        changes: [{ kind: "feature", key: "offers", old: "professional", new: "growth", from: "now", gain: 14, lose: 0 }],
        undo_of: null,
        undone_by: null,
        created_at: at(-2),
      },
      {
        id: 1,
        actor_name: "Ali",
        reason: "Business fee down to win bigger shops",
        changes: [{ kind: "limit", plan: "professional", field: "order_price_iqd", old: 55, new: 40, from: "next_renewal", shops: 2, paying: 2 }],
        undo_of: null,
        undone_by: null,
        created_at: at(-9),
      },
    ],
    shops: [],
  };
}

function effectOf(change: PendingChange, nowMs: number): ChangeEffect {
  if (change.kind === "feature") {
    const rank = { starter: 1, growth: 2, professional: 3 } as const;
    const old = PLAN_FEATURES[change.key as keyof typeof PLAN_FEATURES];
    const plansBetween = (["starter", "growth", "professional"] as const).filter(
      (p) => rank[p] >= Math.min(rank[old], rank[change.min_plan]) && rank[p] < Math.max(rank[old], rank[change.min_plan]),
    );
    const count = plansBetween.reduce((sum, p) => sum + SHOPS[p] + (p === "growth" ? 5 : 0), 0);
    const opening = rank[change.min_plan] < rank[old];
    return { kind: "feature", key: change.key, old, new: change.min_plan, from: "now", gain: opening ? count : 0, lose: opening ? 0 : count };
  }
  if (change.field === "base_price_iqd" || change.field === "order_price_iqd") {
    return {
      kind: "limit", plan: change.plan, field: change.field, old: null, new: change.value, from: "next_renewal",
      shops: SHOPS[change.plan], paying: Math.max(0, SHOPS[change.plan] - 5), first_renewal: new Date(nowMs + 4 * DAY).toISOString(),
    };
  }
  return { kind: "limit", plan: change.plan, field: change.field, old: null, new: change.value, from: "now", shops: SHOPS[change.plan], over: change.field === "max_products" ? 1 : 0 };
}

export function PlansSample() {
  const [lang, setLang] = useMerchantsLang();
  const [nowMs] = useState(() => Date.now());
  const board = useMemo(() => samplePlanBoard(nowMs), [nowMs]);
  const actions = useMemo<PlanActions>(() => {
    const answer = (changes: PendingChange[], applied: boolean): ApplyAnswer => ({
      success: true, applied, version: 2, changes: changes.map((c) => effectOf(c, nowMs)),
    });
    return {
      dryRun: async (changes) => answer(changes, false),
      save: async (changes) => answer(changes, true),
      undoCheck: async () => answer([{ kind: "feature", key: "offers", min_plan: "professional" }], false),
      undo: async () => answer([], true),
      refusal: () => null,
      tries: {
        searchShops: async (q) => [
          { tenant_id: "t3", display_id: 100240, name: `${q} Boutique`, plan: "growth" },
          { tenant_id: "t4", display_id: 100241, name: `${q} Store`, plan: "starter" },
        ],
        start: async () => null,
        end: () => undefined,
        ending: null,
      },
    };
  }, [nowMs]);

  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <PlansView
          board={board}
          nowMs={nowMs}
          actions={actions}
          langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />}
          startSide={{
            cell: { kind: "limit", plan: "growth", field: "base_price_iqd" },
            pending: [{ kind: "limit", plan: "growth", field: "base_price_iqd", value: 29000 }],
          }}
        />
      </div>
    </ConsoleLangProvider>
  );
}
