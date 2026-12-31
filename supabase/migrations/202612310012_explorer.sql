-- Only the masked Shanghai archive and whitelisted, non-price profiles belong here.
create table if not exists housing_private.explorer_v1(
 kind text not null check (kind in ('bj','sh','directory')),
 code text not null,
 part integer not null check(part >= 0),
 body jsonb not null,
 primary key(kind, code, part),
 check (case when kind='directory' then jsonb_typeof(body)='array' and jsonb_array_length(body)<=150
    else part=0 and jsonb_typeof(body->'sales')='array' and (kind='sh' or body->'sales'='[]'::jsonb) end)
);
alter table housing_private.explorer_v1 enable row level security;
revoke all on housing_private.explorer_v1 from public, anon, authenticated;

create or replace function public.housing_explorer(p_kind text,p_code text,p_query text default '',p_page integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := housing_private.verified_uid();
  result jsonb;
  term text := lower(trim(p_query));
begin
  if not housing_private.check_read_limit(uid) then return jsonb_build_object('error','rate_limited'); end if;
  if p_kind in ('bj','sh') and length(p_code)=16 then
    select body into result from housing_private.explorer_v1 where kind=p_kind and code=p_code and part=0;
    return coalesce(result, '{"profile":{},"sales":[]}'::jsonb);
  end if;
  if p_kind='directory' and length(p_code) between 1 and 50 and length(term) between 1 and 60 and p_page between 0 and 1200 then
    select jsonb_agg(item order by part,ord) into result from (
      select a.part, r.item, r.ord
      from housing_private.explorer_v1 a cross join lateral jsonb_array_elements(a.body) with ordinality as r(item,ord)
      where a.kind='directory' and a.code=p_code and strpos(lower(concat_ws(' ',item->>0,item->>1,item->>2,item->>3)),term)>0
      order by a.part, r.ord limit 21 offset 20*p_page
    ) s;
    return coalesce(result,'[]'::jsonb);
  end if;
  return jsonb_build_object('error','invalid_parameters');
end;
$$;
revoke all on function public.housing_explorer(text,text,text,integer) from public,anon;
grant execute on function public.housing_explorer(text,text,text,integer) to authenticated;
