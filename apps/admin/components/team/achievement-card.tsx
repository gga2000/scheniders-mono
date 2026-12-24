import type { ReactNode } from "react";
import {
  Award, Bell, Building2, Crosshair, Crown, Flame, Lock, Rocket, Store, Target, Trophy, Users, Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AchievementDefinition, AchievementIcon } from "@/types/leads";

/*
 * Round 17 (C-06): the wall drew each achievement as an emoji (a trophy, a
 * rocket, a crown), where the console uses icons only. Each achievement now
 * shows the Lucide icon its definition names, in ink; its colour stays on the tile.
 */
const ACHIEVEMENT_ICONS: Record<AchievementIcon, LucideIcon> = {
  Target, Crosshair, Zap, Trophy, Award, Store, Building2, Flame, Rocket, Bell, Crown, Users,
};

/** One achievement, on the team's wall and on a member's page. A locked one is a goal, so it reads as clearly as the rest. */
export function AchievementCard({ achievement, unlocked, children }: { achievement: AchievementDefinition; unlocked: boolean; children?: ReactNode }) {
  const Icon = ACHIEVEMENT_ICONS[achievement.icon];
  return (
    <div
      className={cn(
        "flex flex-col p-5",
        unlocked ? "pastel-card" : "rounded-3xl border border-dashed border-foreground/20 bg-foreground/[0.03]",
      )}
    >
      <div
        className={cn("mb-3 flex h-12 w-12 items-center justify-center rounded-xl", !unlocked && "bg-foreground/5")}
        style={unlocked ? { backgroundColor: `${achievement.color}2E` } : undefined}
      >
        {unlocked ? (
          <Icon className="h-5 w-5 text-foreground" role="img" aria-label={achievement.name} />
        ) : (
          <Lock className="h-5 w-5 text-foreground/70" role="img" aria-label="Locked" />
        )}
      </div>
      <h3 className="text-sm font-bold text-foreground">{achievement.name}</h3>
      <p className="mt-0.5 text-[13px] text-foreground/70">{achievement.description}</p>
      {children && <div className="mt-auto pt-3">{children}</div>}
    </div>
  );
}
