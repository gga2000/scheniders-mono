"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { answerLostWords } from "@/lib/answer-lost";
import { okOrLoadFailure } from "@/lib/load-failure";
import { sendStep } from "@/lib/send-json";
import type { CreateSavedViewInput, SavedViewRow, SavedViewsAnswer, TeamSavedView } from "@/lib/saved-views";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { useAdminStore } from "@/store/use-admin-store";
import type { SavedView } from "@/types/admin";

const KEY = ["admin", "merchants", "saved-views"] as const;
const URL = "/api/merchants/saved-views";

/** A lost answer may have saved or deleted the view: look at the menu before pressing again. */
export const SAVED_VIEW_UNSURE = answerLostWords("the saved views");

/** The team's shared views and the signed-in person's own, oldest first. */
export function useSavedViews() {
  return useQuery<TeamSavedView[]>({
    queryKey: KEY,
    queryFn: async () =>
      ((await okOrLoadFailure(await adminFetch(URL), "the saved views").json()) as SavedViewsAnswer).views,
    staleTime: 60_000,
  });
}

/** Saves the list's filters under a name, once per ask (a press again after a lost answer saves once). */
export function useSaveView() {
  const queryClient = useQueryClient();
  const saveOnce = useSaveOnce();
  return useMutation({
    mutationFn: (input: CreateSavedViewInput) => saveOnce<{ view: SavedViewRow }>(URL, input, SAVED_VIEW_UNSURE),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteView() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      sendStep<{ success: true }>(`${URL}/${id}`, undefined, "DELETE", SAVED_VIEW_UNSURE),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The request id of a browser-kept view's upload: the uuid in its own id
 * ("view-<uuid>"), so two menus on one page, or a reload mid-upload, save it
 * once. An id of another shape gets a fresh one.
 */
function uploadId(view: SavedView): string {
  const tail = view.id.replace(/^view-/, "");
  return UUID.test(tail) ? tail : crypto.randomUUID();
}

/**
 * Views this browser kept before saved views moved to the database are
 * uploaded once, as the signed-in person's own unshared views, and then
 * forgotten here, so nothing saved is lost. Only while the database holds
 * none of theirs: someone who already has views there uploaded before.
 */
export function useUploadLocalViews(views: TeamSavedView[] | undefined) {
  const queryClient = useQueryClient();
  const localViews = useAdminStore((s) => s.savedViews);
  const dropLocalViews = useAdminStore((s) => s.dropLocalViews);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || views === undefined) return;
    const toUpload = localViews.filter((v) => !v.isDefault);
    if (toUpload.length === 0 || views.some((v) => v.mine)) return;
    started.current = true;

    void (async () => {
      const uploaded: string[] = localViews.filter((v) => v.isDefault).map((v) => v.id);
      for (const view of toUpload) {
        try {
          await sendStep(
            URL,
            {
              name: view.name.trim().slice(0, 60),
              filters: view.filters,
              shared: false,
              request_id: uploadId(view),
            },
            "POST",
            SAVED_VIEW_UNSURE,
          );
          uploaded.push(view.id);
        } catch (error) {
          // Kept in the browser, so the next visit tries again; the menu still loads.
          console.error(`Could not upload the saved view "${view.name}":`, error);
        }
      }
      dropLocalViews(uploaded);
      await queryClient.invalidateQueries({ queryKey: KEY });
    })();
  }, [views, localViews, dropLocalViews, queryClient]);
}
