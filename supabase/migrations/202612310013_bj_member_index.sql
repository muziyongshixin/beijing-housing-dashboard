-- Both snapshots contain aggregate statistics only. Neither is a Pages asset.
create table if not exists housing_private.bj_member_index (
  section text primary key check (section in ('city','homes')),
  revision bigint not null,
  last_sale date not null,
  snapshot bytea not null check (octet_length(snapshot) between 20 and 3000000)
);
alter table housing_private.bj_member_index enable row level security;
revoke all on housing_private.bj_member_index from public, anon, authenticated;

-- A separate non-billable path keeps an expired, downgraded or switched
-- session from inadvertently billing a metered subscription on navigation.
create or replace function public.housing_bj_latest(
  p_section text, p_district text default null, p_business_area text default null,
  p_community text default null, p_request_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := housing_private.verified_uid();
  result jsonb;
begin
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  if not housing_private.is_super_admin(uid) and not exists (
      select 1 from housing_private.paid_tokens
      where redeemed_by=uid and revoked_at is null and expires_at>now() and max_views is null
  ) then
    raise exception 'unmetered_access_required' using errcode='42501';
  end if;
  if p_section='home' then
    -- Use exactly the same price view, cut-off, receipt and read limit as
    -- single purchases. Roll back any charge if access changed concurrently.
    result := public.housing_view_community(p_district,p_business_area,p_community,p_request_id);
    if result->>'charged'='true' then
      raise exception 'unmetered_access_required' using errcode='42501';
    end if;
    return result;
  end if;
  if not housing_private.check_read_limit(uid) then
    return jsonb_build_object('error','rate_limited');
  end if;
  if p_section not in ('city','homes') or p_section is null then
    return jsonb_build_object('error','invalid_parameters');
  end if;
  select jsonb_build_object('through',b.last_sale,'revision',b.revision,
    'snapshot',encode(b.snapshot,'base64')) into result
    from housing_private.bj_member_index b
    join housing_private.market_dataset m on m.revision=b.revision
    where b.section=p_section;
  return coalesce(result,jsonb_build_object('error','snapshot_unavailable'));
end;
$$;
revoke all on function public.housing_bj_latest(text,text,text,text,uuid) from public,anon;
grant execute on function public.housing_bj_latest(text,text,text,text,uuid) to authenticated;
notify pgrst, 'reload schema';
