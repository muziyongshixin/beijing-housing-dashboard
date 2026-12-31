-- All calls originate from the authenticated Edge handler. No client-supplied
-- metrics, answers or user IDs can reach these routines from the public API.
create table if not exists housing_private.insight_snapshot (
  id boolean primary key default true check(id),
  version text not null check(length(version)=64),
  revision bigint not null
);
create table if not exists housing_private.insight_facts (
  version text not null check(length(version)=64),
  scope text not null check(scope in ('bj-history','bj-current','sh-history')),
  code text not null,
  place jsonb not null check(jsonb_array_length(place) in (1,3)),
  periods jsonb not null check(jsonb_array_length(periods)=5),
  primary key(version,scope,code)
);
create table if not exists housing_private.insight_cache (
  cache_key text primary key,
  lease uuid,
  owner_id uuid,
  reserved_until timestamptz,
  created_at timestamptz,
  retry_after timestamptz,
  advice jsonb check(octet_length(advice::text)<4096)
);
create table if not exists housing_private.insight_limits (
  day date not null,
  actor text not null,
  used integer not null,
  primary key(day,actor)
);
alter table housing_private.insight_snapshot enable row level security;
alter table housing_private.insight_facts enable row level security;
alter table housing_private.insight_cache enable row level security;
alter table housing_private.insight_limits enable row level security;
revoke all on housing_private.insight_snapshot,housing_private.insight_facts,
  housing_private.insight_cache,housing_private.insight_limits from public,anon,authenticated,service_role;

create or replace function public.housing_ai_report(
  p_uid uuid, p_scope text, p_ids text[], p_period integer,
  p_receipt uuid default null, p_refresh boolean default false,
  p_lease uuid default null, p_advice jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  ids text[];
  n integer := cardinality(p_ids);
  is_district boolean;
  admin boolean;
  unlimited boolean;
  snapshot housing_private.insight_snapshot;
  facts jsonb;
  result jsonb;
  key text;
  cached housing_private.insight_cache;
  lease_id uuid;
  today date := (now() at time zone 'UTC')::date;
  actor_id text := p_uid::text;
  use_count integer;
  valid_cache boolean;
begin
  perform housing_private.market_user(p_uid);
  if n is null or n not between 1 and 3 or p_period is null or p_period not between 0 and 4
    or p_scope is null or p_scope not in ('bj-history','bj-current','sh-history')
    or p_refresh is null or (p_advice is not null and p_lease is null)
    then return jsonb_build_object('error','invalid_request'); end if;
  select array_agg(distinct s order by s) into ids from unnest(p_ids) t(s);
  is_district := left(ids[1],2)='d:';
  if cardinality(ids)<>n or (is_district and n<2) or exists (
    select 1 from unnest(ids) t(s) where s is null or length(s)>48 or
    (is_district and left(s,2)<>'d:') or (not is_district and s!~'^[a-f0-9]{16}$')
  ) then return jsonb_build_object('error','invalid_request'); end if;

  -- Check on every read, including cached results and completion after inference.
  admin:=housing_private.is_super_admin(p_uid);
  if not admin and (p_refresh or housing_private.paid_until(p_uid) is null) then
    return jsonb_build_object('error','membership_required');
  end if;
  if p_lease is null and not housing_private.check_read_limit(p_uid) then
    return jsonb_build_object('error','rate_limited');
  end if;
  select * into snapshot from housing_private.insight_snapshot where id;
  if not found or (p_scope='bj-current' and snapshot.revision<>(select revision from housing_private.market_dataset where id))
    then return jsonb_build_object('error','snapshot_unavailable'); end if;
  unlimited:=admin or exists(select 1 from housing_private.paid_tokens
    where redeemed_by=p_uid and revoked_at is null and expires_at>now() and max_views is null);
  if p_scope='bj-current' and not unlimited then
    -- A metered member may only analyze an already opened community in this
    -- session. Even the final successful view remains usable without a second debit.
    if n<>1 or p_receipt is null or not exists (
      select 1 from housing_private.view_receipts r
        join housing_private.paid_tokens t on t.id=r.token_id
        join housing_private.communities c on c.id=r.community_id
        join housing_private.insight_facts f on f.version=snapshot.version and f.scope=p_scope
          and f.code=ids[1] and f.place=jsonb_build_array(c.district,c.business_area,c.community)
      where r.user_id=p_uid and r.request_id=p_receipt and t.redeemed_by=p_uid
        and t.revoked_at is null and t.expires_at>now()
    ) then return jsonb_build_object('error','community_locked'); end if;
  end if;
  select jsonb_agg(jsonb_build_object('id',code,'m',periods->p_period) order by code) into facts
    from housing_private.insight_facts where version=snapshot.version and scope=p_scope and code=any(ids);
  if facts is null or jsonb_array_length(facts)<>n then return jsonb_build_object('error','unknown_target'); end if;
  -- No comparable-area data outside the individual receipt.
  if p_scope='bj-current' and not unlimited then
    facts:=jsonb_set(jsonb_set(facts,'{0,m,7}','null'),'{0,m,8}','null');
  end if;
  result:=jsonb_build_object('facts',facts,'scope',p_scope,'period',p_period,'admin',admin);
  if exists(select 1 from jsonb_array_elements(facts) x where (x->'m'->>0)::int<6 or (x->'m'->>1)::int<3)
    then return result||jsonb_build_object('status','sparse'); end if;
  key:=encode(sha256(convert_to(jsonb_build_array('oss20-v4',snapshot.version,p_scope,p_period,facts)::text,'UTF8')),'hex');
  insert into housing_private.insight_cache(cache_key) values(key) on conflict do nothing;
  select * into cached from housing_private.insight_cache where cache_key=key for update;
  valid_cache:=cached.advice is not null and cached.created_at>now()-interval '30 days';
  if p_lease is not null then
    if cached.lease is distinct from p_lease or cached.owner_id is distinct from p_uid or cached.reserved_until<now()
      then return jsonb_build_object('error','stale_report'); end if;
    update housing_private.insight_cache set lease=null,owner_id=null,reserved_until=null,
      retry_after=case when p_advice is null then now()+interval '15 minutes' end,
      advice=coalesce(p_advice,advice),created_at=case when p_advice is null then created_at else now() end
      where cache_key=key returning * into cached;
    if p_advice is null and not valid_cache then return result||jsonb_build_object('status','unavailable'); end if;
    return result||jsonb_build_object('status','ready','advice',cached.advice,'created',cached.created_at,
       'cached',p_advice is null,'refresh_failed',p_advice is null);
  end if;
  if valid_cache and not p_refresh then
    return result||jsonb_build_object('status','ready','advice',cached.advice,'created',cached.created_at,'cached',true);
  end if;
  if cached.reserved_until>now() then return jsonb_build_object('status','pending'); end if;
  if cached.retry_after>now() and not p_refresh then return result||jsonb_build_object('status','unavailable'); end if;

  -- Reserve before the network call. Cache reads never consume generation slots.
  delete from housing_private.insight_limits where day<today-2;
  if not admin then
    insert into housing_private.insight_limits as l values(today,actor_id,1)
      on conflict(day,actor) do update set used=l.used+1 where l.used<20 returning used into use_count;
    if not found then return result||jsonb_build_object('status','limit'); end if;
  end if;
  insert into housing_private.insight_limits as l values(today,'all',1)
    on conflict(day,actor) do update set used=l.used+1 where l.used<80 returning used into use_count;
  if not found then
    if not admin then update housing_private.insight_limits set used=used-1 where day=today and actor=actor_id; end if;
    if valid_cache then return result||jsonb_build_object('status','ready','advice',cached.advice,
      'created',cached.created_at,'cached',true,'refresh_failed',true); end if;
    return result||jsonb_build_object('status','limit');
  end if;
  lease_id:=gen_random_uuid();
  update housing_private.insight_cache set lease=lease_id,owner_id=p_uid,reserved_until=now()+interval '55 seconds'
    where cache_key=key;
  return result||jsonb_build_object('status','generate','lease',lease_id);
end;
$$;
revoke all on function public.housing_ai_report(uuid,text,text[],integer,uuid,boolean,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.housing_ai_report(uuid,text,text[],integer,uuid,boolean,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
