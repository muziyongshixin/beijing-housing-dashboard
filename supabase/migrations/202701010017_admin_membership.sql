-- Super-admin account operations. Direct grants use the existing paid_tokens
-- checks, with no redeemable code. Never delete an order or its view receipts.
create table housing_private.membership_changes (
  request_id uuid primary key,
  actor_id uuid not null,
  user_id uuid not null,
  action text not null check (action in ('refill','reset','cancel')),
  note text not null check (length(note)<=200),
  parameters jsonb not null,
  before_state jsonb not null,
  after_state jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);
create index membership_changes_user on housing_private.membership_changes(user_id,created_at desc);
alter table housing_private.membership_changes enable row level security;
revoke all on housing_private.membership_changes from public,anon,authenticated;

-- Internal IDs keep changes bound to exactly the plans that were reviewed.
-- Exhausted (but unexpired) plans still count for cancellation / quota reset.
create function housing_private.member_plans(p_uid uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'active',coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'expires_at',expires_at,'duration_days',duration_days,
      'max_views',max_views,'used_views',used_views
    ) order by expires_at,id) filter (where redeemed_by is not null),'[]'::jsonb),
    'pending',coalesce(jsonb_agg(id order by id) filter (where redeemed_by is null),'[]'::jsonb)
  ) from housing_private.paid_tokens
  where revoked_at is null and (
    (redeemed_by=p_uid and expires_at>now()) or
    (redeemed_by is null and intended_user_id=p_uid and redeem_before>now())
  );
$$;
revoke all on function housing_private.member_plans(uuid) from public,anon,authenticated;

create function public.housing_admin_member(
  p_email text, p_action text default 'lookup', p_expected_version text default null,
  p_request_id uuid default null, p_duration_days integer default null,
  p_max_views integer default null, p_unlimited boolean default false,
  p_revoke_pending boolean default false, p_note text default ''
) returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  actor uuid:=housing_private.require_admin();
  email_key text:=lower(btrim(p_email));
  target uuid;
  protected boolean;
  plans jsonb;
  original jsonb;
  version text;
  args jsonb;
  previous housing_private.membership_changes;
  replayed boolean:=false;
  summary jsonb;
  history jsonb;
begin
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  if not housing_private.check_read_limit(actor) then
    return jsonb_build_object('error','rate_limited');
  end if;
  if email_key is null or length(email_key) not between 3 and 254 or position('@' in email_key)<2
    or p_action is null or p_action not in ('lookup','reset','refill','cancel')
    or p_unlimited is null or p_revoke_pending is null or p_note is null or length(p_note)>200
    or (p_action<>'lookup' and (p_request_id is null or p_expected_version is null
                                or p_expected_version !~ '^[0-9a-f]{64}$'))
    or (p_action='reset' and (p_duration_days is null or p_duration_days not between 1 and 3660
        or p_unlimited<>(p_max_views is null) or (p_max_views is not null and p_max_views not between 1 and 1000000)))
    or (p_action<>'reset' and (p_duration_days is not null or p_max_views is not null or p_unlimited))
    or (p_action<>'cancel' and p_revoke_pending)
  then return jsonb_build_object('error','invalid_membership_parameters'); end if;

  -- No prefix or wildcard search, no list of accounts. Fail closed on ambiguity.
  begin
    select u.id into strict target from auth.users u
      where lower(u.email)=email_key and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false);
  exception when no_data_found or too_many_rows then
    return jsonb_build_object('error','recipient_not_verified');
  end;
  protected:=target=actor or housing_private.is_super_admin(target);
  if p_action<>'lookup' then
    if protected then return jsonb_build_object('error','protected_account'); end if;
    args:=jsonb_build_object('version',p_expected_version,'duration_days',p_duration_days,
      'max_views',p_max_views,'unlimited',p_unlimited,'revoke_pending',p_revoke_pending);
    perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,17));
    -- Serialize even for a newly registered user with no account/plan rows.
    -- Lock in the same account -> token order as paid detail/report reads.
    perform 1 from auth.users u where u.id=target and lower(u.email)=email_key
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) for no key update;
    if not found then return jsonb_build_object('error','membership_changed'); end if;
    if housing_private.is_super_admin(target) then return jsonb_build_object('error','protected_account'); end if;
    select * into previous from housing_private.membership_changes where request_id=p_request_id;
    if found then
      if previous.actor_id<>actor or previous.user_id<>target or previous.action<>p_action
         or previous.parameters<>args or previous.note<>btrim(p_note)
      then return jsonb_build_object('error','membership_request_conflict'); end if;
      replayed:=true;
    else
      perform 1 from housing_private.accounts where user_id=target for update;
      perform 1 from housing_private.paid_tokens where revoked_at is null and (
        (redeemed_by=target and expires_at>now()) or
        (redeemed_by is null and intended_user_id=target and redeem_before>now())
      ) order by id for update;
    end if;
  end if;

  plans:=housing_private.member_plans(target);
  -- A charge, new redemption, account change or intervening admin operation
  -- invalidates a previously opened confirmation, even across browser tabs.
  -- Return the same current snapshot on lookup, success and retry. A write
  -- takes a second pass to pick up its audit entry, never to mutate again.
  loop
    select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) into history
      from (select action,note,created_at,jsonb_array_length(before_state->'active') as prior_count,
              case when action='reset' then (parameters->>'duration_days')::int end as days,
              case when action='reset' then (parameters->>'max_views')::int end as views,
              case when action='refill' then (select sum((item->>'used_views')::int)
                from jsonb_array_elements(before_state->'active') item where item->>'max_views' is not null)
              end as restored,
              case when (parameters->>'revoke_pending')::boolean
                then jsonb_array_length(before_state->'pending') else 0 end as voided
            from housing_private.membership_changes
            where user_id=target order by created_at desc limit 3) x;
    version:=encode(sha256(convert_to(jsonb_build_array(target,email_key,plans,
      history->0->'created_at')::text,'UTF8')),'hex');
    exit when p_action='lookup' or replayed or original is not null;
    if p_expected_version<>version then return jsonb_build_object('error','membership_changed'); end if;
    original:=plans;

    if p_action='refill' then
      update housing_private.paid_tokens set used_views=0
        where id in (select (v->>'id')::uuid from jsonb_array_elements(plans->'active') v)
          and redeemed_by=target and revoked_at is null and expires_at>now()
          and max_views is not null and used_views>0;
      if not found then return jsonb_build_object('error','no_used_views'); end if;
    else
      if p_action='cancel' and jsonb_array_length(plans->'active')=0 and
         (not p_revoke_pending or jsonb_array_length(plans->'pending')=0)
      then return jsonb_build_object('error','no_active_membership'); end if;
      update housing_private.paid_tokens set revoked_at=now(),
        revoke_reason='admin_'||p_action||' '||p_request_id::text
        where revoked_at is null and (
          (redeemed_by=target and id in (select (v->>'id')::uuid from jsonb_array_elements(plans->'active') v))
          or (p_revoke_pending and intended_user_id=target and redeemed_by is null
              and id in (select v::uuid from jsonb_array_elements_text(plans->'pending') v))
        );
      if p_action='reset' then
        -- Already redeemed, bound to this account, no code generated for delivery.
        insert into housing_private.paid_tokens(
          order_ref,token_hash,duration_days,redeem_before,intended_user_id,redeemed_by,
          redeemed_at,expires_at,max_views,issued_by
        ) values (
          'ADMIN-'||p_request_id::text,encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'),
          p_duration_days,now(),target,target,now(),now()+make_interval(days=>p_duration_days),
          p_max_views,actor
        );
      end if;
    end if;

    plans:=housing_private.member_plans(target);
    insert into housing_private.membership_changes(
      request_id,actor_id,user_id,action,note,parameters,before_state,after_state
    ) values (p_request_id,actor,target,p_action,btrim(p_note),args,original,plans);
  end loop;

  select jsonb_build_object(
    'active_count',count(*),'pending_count',jsonb_array_length(plans->'pending'),
    'expires_at',max((v->>'expires_at')::timestamptz),
    'unlimited_views',coalesce(bool_or(v->>'max_views' is null),false),
    'metered_used',coalesce(sum((v->>'used_views')::int) filter(where v->>'max_views' is not null),0),
    'remaining_views',case when bool_or(v->>'max_views' is null) then null else
      coalesce(sum(greatest(0,(v->>'max_views')::int-(v->>'used_views')::int)),0) end,
    'plans',coalesce(jsonb_agg(v-'id' order by v->>'expires_at'),'[]'::jsonb)
  ) into summary from jsonb_array_elements(plans->'active') v;
  return summary||jsonb_build_object('ok',true,'email',email_key,'protected',protected,
    'version',version,'history',history,'replayed',replayed);
end;
$$;
revoke all on function public.housing_admin_member(text,text,text,uuid,integer,integer,boolean,boolean,text) from public,anon;
grant execute on function public.housing_admin_member(text,text,text,uuid,integer,integer,boolean,boolean,text) to authenticated;
notify pgrst,'reload schema';
