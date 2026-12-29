-- Tips paid by VietQR (Buy the town a coffee): a third kind next to digital and print. No file, no stock, any quantity up to 20.
alter table public.catalog_items drop constraint if exists catalog_items_kind_check;
alter table public.catalog_items add constraint catalog_items_kind_check check (kind in ('digital', 'print', 'tip'));
alter table public.order_items drop constraint if exists order_items_kind_check;
alter table public.order_items add constraint order_items_kind_check check (kind in ('digital', 'print', 'tip'));
