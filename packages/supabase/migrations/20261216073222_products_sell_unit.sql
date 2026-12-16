alter table public.products
    add column if not exists sell_unit text,
    add column if not exists unit_step numeric(4, 2);

alter table public.products
    drop constraint if exists products_sell_unit_check,
    add constraint products_sell_unit_check check (
        (sell_unit is null and unit_step is null)
        or (sell_unit in ('kg', 'm', 'l') and unit_step in (0.1, 0.25, 0.5, 1))
    );

comment on column public.products.sell_unit is 'kg | m | l; null = sold by the piece. Quantities stay whole steps of unit_step.';
comment on column public.products.unit_step is 'Smallest amount sold, in sell_unit; products.price is the price of one step.';

grant select (sell_unit, unit_step) on public.products to authenticated, anon;
grant insert (sell_unit, unit_step) on public.products to authenticated;
grant update (sell_unit, unit_step) on public.products to authenticated;
