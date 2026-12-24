"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useMemo } from "react";
import { ACHIEVEMENTS, type AdminEmployee } from "@/types/leads";
import { AchievementCard } from "./achievement-card";
import { personName } from "./person-face";

/** Faces shown on a card before "+2". */
const FACES = 5;

export function TeamAchievementWall({ employees }: { employees: AdminEmployee[] }) {
  const holders = useMemo(
    () => new Map(ACHIEVEMENTS.map((ach) => [ach.key, employees.filter((emp) => emp.achievements.includes(ach.key))])),
    [employees],
  );
  const reached = [...holders.values()].filter((people) => people.length > 0).length;

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-foreground/70">
        <span className="font-semibold text-foreground">
          {reached} of {ACHIEVEMENTS.length}
        </span>{" "}
        reached by someone on the team
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {ACHIEVEMENTS.map((ach) => {
          const people = holders.get(ach.key) ?? [];
          return (
            <AchievementCard key={ach.key} achievement={ach} unlocked={people.length > 0}>
              <div className="border-t border-[var(--card-border)] pt-3">
                {people.length === 0 ? (
                  <p className="text-xs text-foreground/70">No one yet</p>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center -space-x-2">
                      {people.slice(0, FACES).map((emp) =>
                        emp.avatar_url ? (
                          <ThumbImg
                            size={28}
                            key={emp.id}
                            src={emp.avatar_url}
                            alt={personName(emp)}
                            title={personName(emp)}
                            className="h-7 w-7 rounded-full border-2 border-[var(--card-bg)] object-cover"
                          />
                        ) : (
                          <span
                            key={emp.id}
                            title={personName(emp)}
                            className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--card-bg)] bg-[color-mix(in_srgb,var(--foreground)_10%,var(--card-bg))] text-xs font-bold text-foreground"
                          >
                            {personName(emp).charAt(0).toUpperCase()}
                          </span>
                        ),
                      )}
                    </div>
                    <p className="name-dir min-w-0 truncate text-xs text-foreground/70" title={people.map(personName).join(", ")}>
                      {people.length === 1 ? personName(people[0]) : `${people.length} people`}
                    </p>
                  </div>
                )}
              </div>
            </AchievementCard>
          );
        })}
      </div>
    </div>
  );
}
