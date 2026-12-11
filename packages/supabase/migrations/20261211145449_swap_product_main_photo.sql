-- Product editor: «خليها الرئيسية» swaps a gallery photo with the main one in
-- ONE step. It used to be two writes (the product's image_url, then the
-- gallery row), so a failed second write or a restored draft left the same
-- photo twice: as the main one and in the strip.
--
-- security invoker: the caller's RLS (products.edit on both tables) and column
-- grants apply, so a merchant can only swap photos of their own shop.
-- p_main is the main photo the editor shows; p_expected_updated_at is the
-- product version the editor last saved. If either moved on (someone else
-- saved), nothing changes and the editor says "changed elsewhere".
create or replace function public.swap_product_main_photo(
    p_product uuid,
    p_image uuid,
    p_main text,
    p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_row_url text;
    v_updated timestamptz;
begin
    if coalesce(p_main, '') = '' then
        raise exception 'swap_product_main_photo: product has no main photo' using errcode = '22023';
    end if;

    select pi.image_url into v_row_url
      from public.product_images pi
     where pi.id = p_image and pi.product_id = p_product
       for update;
    if not found then
        raise exception 'swap_product_main_photo: photo not found' using errcode = 'P0002';
    end if;

    update public.products p
       set image_url = v_row_url
     where p.id = p_product
       and p.image_url is not distinct from p_main
       and (p_expected_updated_at is null or p.updated_at = p_expected_updated_at)
    returning p.updated_at into v_updated;
    if not found then
        raise exception 'swap_product_main_photo: product changed since it was loaded' using errcode = '40001';
    end if;

    update public.product_images set image_url = p_main where id = p_image;

    return jsonb_build_object('image_url', v_row_url, 'updated_at', v_updated);
end;
$$;

revoke all on function public.swap_product_main_photo(uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.swap_product_main_photo(uuid, uuid, text, timestamptz) to authenticated;
