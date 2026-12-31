-- Install together with the private offsets using scripts/cloud_price_mask.py.
-- The original transactions, login checks, access dates and charge logic remain
-- intact. No source price, original id list or price key belongs in this file.
create table housing_private.price_offsets (
  id bigint primary key references housing_private.transactions(id) on delete cascade,
  ppm smallint not null check (abs(ppm::integer) between 2000 and 6000)
);
alter table housing_private.price_offsets enable row level security;
revoke all on housing_private.price_offsets from public, anon, authenticated, service_role;

-- Do not silently return originals, omit sales or charge for an empty result
-- if a later data import overlooked its private mask. Raising rolls back the
-- receipt and balance mutation in the same RPC.
create function housing_private.missing_price_offset() returns integer
language plpgsql stable set search_path='' as $$
begin raise exception 'price_mask_unavailable'; end
$$;
revoke all on function housing_private.missing_price_offset() from public, anon, authenticated, service_role;

-- As in price_mask.mask_prices, convert amounts to integer yuan before
-- multiplying. Half-up rounding uses integer arithmetic, including at ties.
create view housing_private.display_transactions with (security_invoker=true) as
with adjusted as (
  select t.*, 1000000 + coalesce(o.ppm::integer,housing_private.missing_price_offset()) as multiplier
  from housing_private.transactions t left join housing_private.price_offsets o using(id)
), amounts as (
  select id,community_id,sale_date,area,
    ((round(unit_price)::bigint * multiplier + 500000) / 1000000)::float8 as unit_price,
    ((round(sale_price*10000)::bigint * multiplier + 500000) / 1000000)::float8 / 10000 as sale_price,
    case when listing_price>0 then
      ((round(listing_price*10000)::bigint * multiplier + 500000) / 1000000)::float8 / 10000
    end as listing_price,
    layout,rooms,orientation,floor,cycle_days
  from adjusted
)
select amounts.*,case when listing_price>0 then sale_price/listing_price-1 end as discount_rate from amounts;
revoke all on housing_private.display_transactions from public, anon, authenticated, service_role;

-- Keep the grants and complete authorization / billing implementation of each
-- existing function. Only change the input relation in these four reviewed
-- bodies. Refuse drift, including an unexpected overload or definition.
do $$
declare r record; definition text; body text;
begin
  for r in select * from (values
    ('public.housing_view_community(text,text,text,uuid)', '248c6b3374702afe4e21a0b81c011064'),
    ('housing_private.housing_new_transactions_internal(text,text,text,date,bigint,integer)', 'a41a410fa5fd463d97bb3c48760bb047'),
    ('public.housing_market_private_rows(uuid,uuid,bigint,integer,jsonb)', 'b2f96203f4ec7b0f0d22c8ab092b2d44'),
    ('housing_private.compute_market(jsonb,jsonb)', '69f454444e32fcba6356f2ba2318f3d1')
  ) f(signature,expected) loop
    select pg_get_functiondef(oid),prosrc into strict definition,body
      from pg_proc where oid=r.signature::regprocedure;
    if md5(body)<>r.expected or position('housing_private.transactions' in body)=0 then
      raise exception 'Review upstream changes in % before migrating',r.signature;
    end if;
    execute replace(definition,'housing_private.transactions','housing_private.display_transactions');
  end loop;
end $$;

-- Old leases cannot publish pre-adjustment results under the new revision.
update housing_private.market_dataset set revision=revision+1;
