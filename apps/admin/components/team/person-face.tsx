import { ThumbImg } from "@scheniders/ui/thumb-img";
import Link from "next/link";
import type { AdminEmployee } from "@/types/leads";

/** What a team member is called: their name, or the start of their email. */
export function personName(person: Pick<AdminEmployee, "display_name" | "email">): string {
  return person.display_name ?? person.email.split("@")[0];
}

/** A team member in a table: photo or letter, name, and the line under it. Opens their page. */
export function PersonLink({ person, note }: { person: Pick<AdminEmployee, "id" | "display_name" | "email" | "avatar_url">; note?: string }) {
  const name = personName(person);
  return (
    <Link href={`/team/${person.id}`} className="group/person flex w-fit max-w-full items-center gap-3">
      {person.avatar_url ? (
        <ThumbImg size={32} src={person.avatar_url} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/10 text-xs font-bold text-foreground" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="min-w-0">
        <span className="name-dir block truncate text-sm font-semibold text-foreground underline-offset-2 group-hover/person:underline" title={name}>
          {name}
        </span>
        {note && (
          <span className="block truncate text-xs text-foreground/70" title={note}>
            {note}
          </span>
        )}
      </span>
    </Link>
  );
}
