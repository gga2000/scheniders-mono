import { z } from "zod";
import { AdvancedFiltersSchema } from "@/lib/advanced-filters";
import { SaveRequestIdSchema } from "@/lib/saved-once";

/*
 * Merchants saved views, kept in the database (admin_saved_views,
 * 20261214201159_admin_saved_views.sql) so every staff computer shows the
 * same list. A view shared with the team shows under TEAM with its maker's
 * name; an unshared one only to its maker, under ONLY ME.
 */

/** The longest view name, as the table's check allows. */
export const SAVED_VIEW_NAME_MAX = 60;

/** One filter value of the Merchants list: a key the list knows, or none. */
const filterValue = z.string().max(60).nullable();

/** What a view puts on the Merchants list: SavedView["filters"] in types/admin.ts. */
export const SavedViewFiltersSchema = z.object({
  planFilter: filterValue,
  statusFilter: filterValue,
  cityFilter: filterValue,
  balanceFilter: filterValue,
  healthFilter: filterValue,
  searchQuery: z.string().max(200).optional(),
  dateRange: z
    .object({ from: z.string().max(40).nullable(), to: z.string().max(40).nullable() })
    .optional(),
  /** Views saved before the Advanced filters worked carry none. */
  advancedFilters: AdvancedFiltersSchema.nullable().optional(),
});

/** POST /api/merchants/saved-views: a name, the list's filters, and whether the team sees it. */
export const CreateSavedViewSchema = z
  .object({
    name: z.string().trim().min(1, "A view needs a name.").max(SAVED_VIEW_NAME_MAX),
    filters: SavedViewFiltersSchema,
    shared: z.boolean(),
  })
  .extend(SaveRequestIdSchema.shape);

export type CreateSavedViewInput = Omit<z.infer<typeof CreateSavedViewSchema>, "request_id">;

/** The columns a route reads of a view. */
export const SAVED_VIEW_COLUMNS = "id, created_by, name, filters, shared, created_at";

/** One stored row, as the database gives it. */
export const SavedViewRowSchema = z.object({
  id: z.string(),
  created_by: z.string(),
  name: z.string(),
  filters: SavedViewFiltersSchema,
  shared: z.boolean(),
  created_at: z.string(),
});

export type SavedViewRow = z.infer<typeof SavedViewRowSchema>;

/** One view as the menu reads it: the row, its maker's name, and what the signed-in person may do. */
export interface TeamSavedView extends SavedViewRow {
  /** The maker's name (their name, else their email); null when no profile names them. */
  creator_name: string | null;
  /** The signed-in person made it. */
  mine: boolean;
  /** The signed-in person may delete it: their own, or any view for a super admin. */
  can_delete: boolean;
}

/** GET /api/merchants/saved-views. */
export interface SavedViewsAnswer {
  views: TeamSavedView[];
}
