-- Current aggregates for active Beijing members. Never issue a receipt or
-- return individual sales here. The existing detail and report RPCs retain
-- their own checks and charges, including the unmetered-only automatic path.
create or replace function public.housing_bj_summary(
  p_section text, p_district text default null,
  p_business_area text default null, p_community text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := housing_private.verified_uid();
  cid bigint;
  last_day date;
  rev bigint;
  result jsonb;
begin
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  if not housing_private.is_super_admin(uid) and not exists (
    select 1 from housing_private.paid_tokens
    where redeemed_by=uid and revoked_at is null and expires_at>now()
      and (max_views is null or used_views<max_views)
  ) then
    raise exception 'membership_required' using errcode='42501';
  end if;
  if not housing_private.check_read_limit(uid) then
    return jsonb_build_object('error','rate_limited');
  end if;
  if p_section in ('city','homes') then
    select jsonb_build_object('through',b.last_sale,'revision',b.revision,
      'snapshot',encode(b.snapshot,'base64')) into result
      from housing_private.bj_member_index b
      join housing_private.market_dataset m on m.revision=b.revision
      where b.section=p_section;
    return coalesce(result,jsonb_build_object('error','snapshot_unavailable'));
  end if;
  if p_section is distinct from 'trend' or p_district is null
      or p_business_area is null or p_community is null then
    return jsonb_build_object('error','invalid_parameters');
  end if;
  select b.last_sale,b.revision into last_day,rev
    from housing_private.bj_member_index b
    join housing_private.market_dataset m on m.revision=b.revision
    where b.section='homes';
  if not found then return jsonb_build_object('error','snapshot_unavailable'); end if;
  select id into cid from housing_private.communities
    where district=p_district and business_area=p_business_area and community=p_community;
  -- Replace January as a whole, including the public Jan 1 overlap. Only
  -- count rows after Jan 1 in the preview of an explicit paid request.
  -- As in build_explorer.monthly, suppress each metric below three samples.
  with sales as (
    select to_char(sale_date,'YYYY-MM') as ym,sale_date,unit_price,sale_price,
      listing_price as ask,listing_price*10000/area as asking_unit,
      (1-sale_price/nullif(listing_price,0))*100 as discount,
      listing_price-sale_price as gap,case when cycle_days>0 then cycle_days end as days
    from housing_private.display_transactions
    where community_id=cid and sale_date between date '2026-01-01' and last_day
  ), monthly as (
    select ym,count(*) filter(where sale_date>=date '2026-01-02') as additional,
      jsonb_build_array(
        case when count(unit_price)>=3 then percentile_cont(.5) within group(order by unit_price) end,
        case when count(asking_unit)>=3 then percentile_cont(.5) within group(order by asking_unit) end,
        case when count(sale_price)>=3 then percentile_cont(.5) within group(order by sale_price) end,
        case when count(ask)>=3 then percentile_cont(.5) within group(order by ask) end,
        case when count(discount)>=3 then percentile_cont(.5) within group(order by discount) end,
        case when count(gap)>=3 then percentile_cont(.5) within group(order by gap) end,
        case when count(days)>=3 then percentile_cont(.5) within group(order by days) end,
        count(*)
      ) as metrics
    from sales group by ym
  )
  select jsonb_build_object('through',last_day,'revision',rev,
    'new_count',coalesce(sum(additional),0),'months',coalesce(jsonb_object_agg(ym,metrics),'{}'::jsonb))
    into result from monthly;
  return result;
end;
$$;
revoke all on function public.housing_bj_summary(text,text,text,text) from public,anon;
grant execute on function public.housing_bj_summary(text,text,text,text) to authenticated;
notify pgrst,'reload schema';
