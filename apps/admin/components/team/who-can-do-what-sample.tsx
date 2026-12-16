"use client";

import type { AdminUser } from "@/hooks/use-admin-users";
import { WhoCanDoWhatTable } from "./who-can-do-what";

/* Invented people for the Previews page: two super admins, three support staff, one removed. */
const PEOPLE: AdminUser[] = [
  { id: "p1", email: "ali@example.com", display_name: "Ali", role: "super_admin", active: true },
  { id: "p2", email: "noor@example.com", display_name: "Noor", role: "support_staff", active: true },
  { id: "p3", email: "karrar@example.com", display_name: "Karrar", role: "support_staff", active: true },
  { id: "p4", email: "mohammed@example.com", display_name: "Mohammed", role: "support_staff", active: true },
  { id: "p5", email: "old@example.com", display_name: "Hassan", role: "support_staff", active: false },
];

export function WhoCanDoWhatSample() {
  return <WhoCanDoWhatTable people={PEOPLE} meId="p1" canRemove />;
}
