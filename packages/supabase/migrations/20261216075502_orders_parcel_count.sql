alter table public.orders
    add column if not exists parcel_count smallint not null default 1
        constraint orders_parcel_count_range check (parcel_count between 1 and 9);

comment on column public.orders.parcel_count is
    'Boxes this order ships in (1-9). Labels print once per box; the courier case stays one.';

grant select (parcel_count) on public.orders to authenticated;