"use client";

import { useState } from "react";
import { slugify } from "@scheniders/shared";
import { useAddCategoryMutation } from "@/hooks/use-categories-query";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { categoryWriteErrorKey } from "@/lib/product-write-error";

/** Adds a category by its name alone, from where a product picks one. `create` gives its id, or null when it was not added (the message says why). */
export function useCreateCategory() {
    const { t } = useLanguage();
    const { mutateAsync } = useAddCategoryMutation();
    const [creating, setCreating] = useState(false);
    const create = async (name: string): Promise<string | null> => {
        if (creating) return null;
        setCreating(true);
        try {
            const created = await mutateAsync({ name, slug: slugify(name), description: null, image_url: null, parent_id: null, display_order: 0, is_visible: true });
            return created.id;
        } catch (error) {
            toast.error(t(categoryWriteErrorKey(error)));
            return null;
        } finally {
            setCreating(false);
        }
    };
    return { create, creating };
}
