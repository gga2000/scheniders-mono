"use client";

import { useQuery } from "@tanstack/react-query";
import { okOrLoadFailure } from "@/lib/load-failure";
import { adminFetch } from "@/lib/admin-fetch";

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  role: string;
  /** False for a person whose access was removed (the row is kept for their history). */
  active?: boolean;
}

export const ADMIN_USERS_KEY = ["admin", "users"] as const;

function useAdminUserList<T>(select: (users: AdminUser[]) => T) {
  return useQuery<AdminUser[], Error, T>({
    queryKey: ADMIN_USERS_KEY,
    queryFn: async () => {
      const res = await adminFetch("/api/admin-users");
      okOrLoadFailure(res, "admin users");
      const data = await res.json();
      return data.users ?? [];
    },
    select,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

const onlyActive = (users: AdminUser[]) => users.filter((u) => u.active !== false);
const everyone = (users: AdminUser[]) => users;

/** People who can sign in now: who mentions, pickers and owners offer. */
export function useAdminUsers() {
  return useAdminUserList(onlyActive);
}

/** Everyone, removed people included (the Team page's access table). */
export function useAllAdminUsers() {
  return useAdminUserList(everyone);
}
