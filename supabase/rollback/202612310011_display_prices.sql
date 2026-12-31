-- Only for a coordinated rollback with the old Pages build and Edge bundle.
-- Leaves the original facts, entitlements, usage, receipts and audit trail intact.
begin;
set local lock_timeout='6s';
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
    if md5(replace(body,'housing_private.display_transactions','housing_private.transactions'))<>r.expected
      or position('housing_private.display_transactions' in body)=0 then
      raise exception 'Review upstream changes in % before rollback',r.signature;
    end if;
    execute replace(definition,'housing_private.display_transactions','housing_private.transactions');
  end loop;
end $$;
drop view housing_private.display_transactions;
drop function housing_private.missing_price_offset();
drop table housing_private.price_offsets;
update housing_private.market_dataset set revision=revision+1;
commit;
