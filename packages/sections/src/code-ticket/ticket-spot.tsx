import type { ReactNode } from "react";
import { cn } from "../helpers/utils";

/**
 * The code's field and the ticket it turns into, in one place. The field stays
 * under the ticket and keeps the room, so nothing around them moves.
 */
export function TicketSpot({
  field,
  ticket,
  forms,
}: {
  field: ReactNode;
  /** Null while no code is on. */
  ticket: ReactNode;
  /** The field is turning into the ticket right now, so it is still seen. */
  forms: boolean;
}) {
  if (!ticket) return field;
  return (
    <div className="grid grid-cols-1">
      <div data-code-field inert className={cn("[grid-area:1/1]", !forms && "invisible")}>
        {field}
      </div>
      <div className="[grid-area:1/1]">{ticket}</div>
    </div>
  );
}
