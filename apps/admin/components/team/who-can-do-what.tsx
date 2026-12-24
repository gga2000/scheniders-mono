"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Check, Loader2, Lock, Minus, UserX, Users } from "lucide-react";
import { useAllAdminUsers, type AdminUser } from "@/hooks/use-admin-users";
import { useRemoveAdminAccess } from "@/hooks/use-admin-user-mutations";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { isAdminRole, roleLabel } from "@/lib/admin-access";
import { ACTION_WORDS, actionRows } from "@/lib/who-can-do-what";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { EmptyState, SkeletonRows, ToneChip } from "@/components/shared/kit";
import { cn } from "@/lib/utils";

/**
 * Settings > Team, "Who can do what" (build plan, package 4, idea 14):
 * actions down the side, people across, a tick where the person's role
 * allows it. The ticks come from lib/admin-permissions.ts, the same list the
 * API checks, so the table cannot say yes where the server says no. Only a
 * super admin sees Remove access, never on their own column.
 */
export function WhoCanDoWhat() {
  const read = useAllAdminUsers();
  const { user, role } = useAdminAuth();
  const canRemove = role === "super_admin";

  if (read.isLoading) {
    return (
      <div aria-label="Loading who can do what">
        <SkeletonRows count={8} />
      </div>
    );
  }
  if (read.isError && !read.data) {
    return <LoadError compact what="who can do what" shows="list" error={read.error} onRetry={() => read.refetch()} retrying={read.isFetching} />;
  }

  return (
    <WhoCanDoWhatTable people={read.data ?? []} meId={user?.id ?? null} canRemove={canRemove}>
      <StaleLine read={read} what="who can do what" kept="list" />
    </WhoCanDoWhatTable>
  );
}

/** The table itself, from a list of people: the Team page reads it, the Previews page passes sample people. */
export function WhoCanDoWhatTable({
  people,
  meId,
  canRemove,
  children,
}: {
  people: AdminUser[];
  meId: string | null;
  canRemove: boolean;
  /** A line under the intro, such as the stale line. */
  children?: ReactNode;
}) {
  const active = sortPeople(people.filter((p) => p.active !== false));
  const removed = people.filter((p) => p.active === false);

  if (active.length === 0) {
    return (
      <EmptyState icon={Users} title="No one can sign in to the admin app">
        People you add with Add employee show here, with what their role lets them do.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-foreground/70">
        What each person can do comes from their role. Only a super admin adds people, changes a role or removes access.
      </p>
      {children}

      <div className="pastel-card p-0 max-lg:overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">Who can do what: actions down the side, people across</caption>
          <thead className="sticky top-0 z-20">
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-[280px] rounded-tl-3xl border-b border-[var(--card-border)] bg-[var(--card-bg)] px-5 pb-3 pt-5 text-left align-bottom text-[13px] font-semibold text-foreground/70">
                Action
              </th>
              {active.map((person) => (
                <th key={person.id} scope="col" className="min-w-[132px] border-b border-[var(--card-border)] bg-[var(--card-bg)] px-3 pb-3 pt-5 text-center align-bottom font-normal last:rounded-tr-3xl">
                  <PersonHead person={person} you={person.id === meId} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {actionRows().map(({ group, actions }) => (
              <GroupRows key={group} group={group} actions={actions} people={active} />
            ))}
          </tbody>
          {canRemove && (
            <tfoot>
              <tr>
                <td className="sticky left-0 z-10 bg-[var(--card-bg)] px-5 py-4 text-xs text-foreground/70">
                  Switches the login off. Their history stays.
                </td>
                {active.map((person) => (
                  <td key={person.id} className="px-3 py-4 text-center">
                    {person.id === meId ? (
                      <span className="text-xs text-foreground/70">You</span>
                    ) : (
                      <RemoveAccess person={person} />
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {removed.length > 0 && (
        <section aria-label="Access removed" className="pastel-card p-5">
          <h2 className="mb-1 text-[15px] font-semibold text-foreground">Access removed</h2>
          <p className="mb-3 text-[13px] text-foreground/70">
            They cannot sign in. Their notes, calls and staff log lines stay. Add them again with Add employee to switch them back on.
          </p>
          <ul className="flex flex-wrap gap-2">
            {removed.map((person) => (
              <li key={person.id}>
                <ToneChip tone="grey" icon={Lock} title={person.email}>
                  {person.display_name}
                </ToneChip>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Super admins first, then by name: the columns that say yes most sit together. */
function sortPeople(people: AdminUser[]): AdminUser[] {
  return [...people].sort((a, b) => {
    const rank = (p: AdminUser) => (p.role === "super_admin" ? 0 : 1);
    return rank(a) - rank(b) || a.display_name.localeCompare(b.display_name);
  });
}

function PersonHead({ person, you }: { person: AdminUser; you: boolean }) {
  const initial = person.display_name.trim().charAt(0).toUpperCase() || "?";
  const superAdmin = person.role === "super_admin";
  return (
    <div className="flex flex-col items-center gap-1.5" title={person.email}>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold",
          superAdmin ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "bg-foreground/10 text-foreground",
        )}
      >
        {initial}
      </span>
      <span className="max-w-[170px] name-dir truncate text-[13px] font-semibold text-foreground" title={person.display_name}>
        {person.display_name}
        {you && <span className="font-normal text-foreground/70"> (you)</span>}
      </span>
      <span className="text-xs text-foreground/70">{roleLabel(person.role)}</span>
    </div>
  );
}

function GroupRows({ group, actions, people }: { group: string; actions: ReturnType<typeof actionRows>[number]["actions"]; people: AdminUser[] }) {
  return (
    <>
      <tr>
        <th
          scope="colgroup"
          colSpan={people.length + 1}
          className="bg-foreground/[0.03] px-5 py-2 text-left text-[13px] font-semibold text-foreground/80"
        >
          {group}
        </th>
      </tr>
      {actions.map((action) => (
        <tr key={action} className="group">
          <th
            scope="row"
            className="sticky left-0 z-10 border-t border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-left font-medium text-foreground group-hover:bg-[color-mix(in_srgb,var(--foreground)_3%,var(--card-bg))]"
          >
            {ACTION_WORDS[action].label}
          </th>
          {people.map((person) => {
            const allowed = isAdminRole(person.role) && hasPermission(person.role, action);
            return (
              <td key={person.id} className="border-t border-[var(--card-border)] px-3 py-2.5 text-center group-hover:bg-foreground/[0.03]">
                {allowed ? (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label={`${person.display_name} can`} />
                  </span>
                ) : (
                  <Minus className="mx-auto h-4 w-4 text-foreground/40" aria-label={`${person.display_name} cannot`} />
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

/** Two steps on the spot: the button turns into "Remove Noor? Yes / Keep". */
function RemoveAccess({ person }: { person: AdminUser }) {
  const remove = useRemoveAdminAccess();
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--ink-red)] ring-1 ring-red-200 transition-colors hover:bg-red-50 dark:ring-red-400/30 dark:hover:bg-red-400/10"
      >
        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
        Remove access
      </button>
    );
  }

  const confirm = () =>
    remove.mutate(person.id, {
      onSuccess: () => {
        setAsking(false);
        toast.success(`${person.display_name} is signed out and cannot sign in again.`);
      },
      onError: (error) => toast.error(error.message),
    });

  return (
    <div role="group" aria-label={`Remove ${person.display_name}'s access`} className="flex flex-col items-center gap-1.5">
      <span className="text-xs font-semibold text-foreground">Remove {person.display_name}?</span>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={confirm}
          disabled={remove.isPending}
          className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:bg-red-600/60"
        >
          {remove.isPending && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
          Yes, remove
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          disabled={remove.isPending}
          className="rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/80 ring-1 ring-[var(--card-border)] hover:bg-foreground/5"
        >
          Keep
        </button>
      </div>
    </div>
  );
}
