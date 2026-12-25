-- Help shoppers find products (store ideas round 3): the ads shelf, the
-- requests left on an empty search, and the questions on a product page.

-- 1. Products now running in a shop's ads. Written only by the Meta sync
--    (service role). Shoppers read which products, never what was spent.
CREATE TABLE public.store_ad_products (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    position   smallint NOT NULL,
    synced_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, product_id)
);
CREATE INDEX idx_store_ad_products_product ON public.store_ad_products (product_id);

ALTER TABLE public.store_ad_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_ad_products FROM anon, authenticated;
GRANT SELECT ON public.store_ad_products TO anon, authenticated;

CREATE POLICY store_ad_products_member_select ON public.store_ad_products
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY store_ad_products_public_read ON public.store_ad_products
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.tenants t
                   WHERE t.id = store_ad_products.tenant_id
                     AND t.status IN ('trial', 'active')));

-- 2. What shoppers searched for and did not find. Left through the store's
--    server only; read and closed by the shop.
CREATE TABLE public.product_wishes (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    wanted     text NOT NULL CHECK (char_length(wanted) BETWEEN 2 AND 300),
    searched   text CHECK (char_length(searched) <= 200),
    phone      text CHECK (char_length(phone) <= 20),
    handled_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_product_wishes_tenant ON public.product_wishes (tenant_id, created_at DESC);

ALTER TABLE public.product_wishes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_wishes FROM anon, authenticated;
GRANT SELECT, DELETE ON public.product_wishes TO authenticated;
GRANT UPDATE (handled_at) ON public.product_wishes TO authenticated;

CREATE POLICY product_wishes_member_select ON public.product_wishes
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY product_wishes_editor_update ON public.product_wishes
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY product_wishes_editor_delete ON public.product_wishes
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'));

-- 3. Questions about a product. Shoppers see a question only once the shop
--    answered it and chose to show it, and never the phone number.
CREATE TABLE public.product_questions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    product_id  uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    question    text NOT NULL CHECK (char_length(question) BETWEEN 2 AND 400),
    phone       text CHECK (char_length(phone) <= 20),
    answer      text CHECK (char_length(answer) BETWEEN 1 AND 800),
    is_public   boolean NOT NULL DEFAULT false,
    answered_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT product_questions_public_is_answered CHECK (NOT is_public OR answer IS NOT NULL)
);
CREATE INDEX idx_product_questions_tenant ON public.product_questions (tenant_id, created_at DESC);
CREATE INDEX idx_product_questions_shown ON public.product_questions (product_id, answered_at DESC) WHERE is_public;

ALTER TABLE public.product_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_questions FROM anon, authenticated;
GRANT SELECT (id, tenant_id, product_id, question, answer, is_public, answered_at) ON public.product_questions TO anon;
GRANT SELECT, DELETE ON public.product_questions TO authenticated;
GRANT UPDATE (answer, is_public, answered_at) ON public.product_questions TO authenticated;

-- For anon only: a signed-in merchant of another shop holds the phone column.
CREATE POLICY product_questions_public_read ON public.product_questions
    FOR SELECT TO anon
    USING (is_public
           AND EXISTS (SELECT 1 FROM public.tenants t
                       WHERE t.id = product_questions.tenant_id
                         AND t.status IN ('trial', 'active')));
CREATE POLICY product_questions_member_select ON public.product_questions
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY product_questions_editor_update ON public.product_questions
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY product_questions_editor_delete ON public.product_questions
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'));

-- A row's product is always its own shop's.
CREATE TRIGGER trg_store_ad_products_same_tenant
    BEFORE INSERT OR UPDATE OF product_id, tenant_id ON public.store_ad_products
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('product_id', 'products', 'id', 'uuid');
CREATE TRIGGER trg_product_questions_same_tenant
    BEFORE INSERT OR UPDATE OF product_id, tenant_id ON public.product_questions
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('product_id', 'products', 'id', 'uuid');

-- 4. One bell line for each. Lines about the same product, or about requests,
--    fold together (group_key).
CREATE FUNCTION public.log_product_question_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name,
        entity_type, entity_id, entity_label, payload, group_key
    ) VALUES (
        NEW.tenant_id, 'customer.question_asked', 'customer', 'tenant', 'Customer',
        'product', NEW.product_id,
        (SELECT p.name FROM public.products p WHERE p.id = NEW.product_id),
        jsonb_build_object('preview', left(NEW.question, 140)),
        'question:' || NEW.product_id::text
    );
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.log_product_question_notification() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_log_product_question_notification
    AFTER INSERT ON public.product_questions
    FOR EACH ROW EXECUTE FUNCTION public.log_product_question_notification();

CREATE FUNCTION public.log_product_wish_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name,
        entity_type, entity_id, entity_label, payload, group_key
    ) VALUES (
        NEW.tenant_id, 'customer.wish_left', 'customer', 'tenant', 'Customer',
        NULL, NULL, NULL,
        jsonb_build_object('preview', left(NEW.wanted, 140)),
        'wish:' || NEW.tenant_id::text
    );
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.log_product_wish_notification() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_log_product_wish_notification
    AFTER INSERT ON public.product_wishes
    FOR EACH ROW EXECUTE FUNCTION public.log_product_wish_notification();

NOTIFY pgrst, 'reload schema';
