-- Retain historical trial selections for audit only. Keep the database
-- coverage starting Sep 2025 for the pinned Edge market aggregation.
-- Public community rows through Jan 1 are now supplied by Pages.
CREATE OR REPLACE FUNCTION housing_private.housing_new_transactions_internal(p_district text, p_business_area text, p_community text, p_after_date date DEFAULT NULL::date, p_after_id bigint DEFAULT NULL::bigint, p_page_size integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := housing_private.verified_uid(); v_cid bigint; v_rows jsonb;
begin
  if p_page_size is null or p_page_size not between 1 and 200
    or (p_after_date is null) <> (p_after_id is null) then
    raise exception 'invalid_pagination' using errcode = '22023';
  end if;
  select id into v_cid from housing_private.communities where
    district = p_district and business_area = p_business_area and community = p_community;
  if not exists(select 1 from housing_private.paid_tokens
      where redeemed_by=v_uid and revoked_at is null and expires_at>now() and max_views is null)
  then raise exception 'community_locked' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sale_date, t.id), '[]'::jsonb) into v_rows from (
    select id, sale_date, area, unit_price, sale_price, listing_price,
      case when listing_price > 0 then listing_price * 10000 / area end as listing_unit_price,
      layout, rooms, orientation, floor, cycle_days, discount_rate
    from housing_private.transactions where community_id = v_cid and sale_date >= date '2026-01-02'
      and (p_after_date is null or (sale_date, id) > (p_after_date, p_after_id))
    order by sale_date, id limit p_page_size
  ) t;
  return jsonb_build_object('transactions', v_rows, 'access', public.housing_access());
end;
$function$;

CREATE OR REPLACE FUNCTION public.housing_access()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=housing_private.verified_uid(); v_exp timestamptz; v_admin boolean;
  v_unlimited boolean; v_remaining bigint;
begin
  v_admin:=housing_private.is_super_admin(v_uid); v_exp:=housing_private.paid_until(v_uid);
  select coalesce(bool_or(max_views is null),false),coalesce(sum(greatest(0,max_views-used_views)),0)
    into v_unlimited,v_remaining from housing_private.paid_tokens
    where redeemed_by=v_uid and revoked_at is null and expires_at>now();
  return jsonb_build_object('user_id',v_uid,'is_admin',v_admin,
    'tier',case when v_admin then 'admin' when v_exp is not null then 'paid' else 'registered' end,
    'free_through','2026-01-01','paid_from','2026-01-02','expires_at',v_exp,
    'unlimited_views',v_admin or v_unlimited,'remaining_views',case when v_admin or v_unlimited then null else v_remaining end,
    'trial_limit',0,'trial_communities','[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.housing_claim_trial(p_district text, p_business_area text, p_community text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform housing_private.verified_uid();
  return jsonb_build_object('ok',false,'code','paid_required');
end;
$function$;

CREATE OR REPLACE FUNCTION public.housing_new_transactions(p_district text, p_business_area text, p_community text, p_after_date date DEFAULT NULL::date, p_after_id bigint DEFAULT NULL::bigint, p_page_size integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=housing_private.verified_uid(); v_cid bigint;
begin
  if not housing_private.check_read_limit(v_uid) then return jsonb_build_object('error','rate_limited','transactions','[]'::jsonb); end if;
  select id into v_cid from housing_private.communities where district=p_district and business_area=p_business_area and community=p_community;
  if not exists(select 1 from housing_private.paid_tokens where redeemed_by=v_uid and revoked_at is null and expires_at>now() and max_views is null)
  then
    if housing_private.paid_until(v_uid) is null then raise exception 'community_locked' using errcode='42501'; end if;
    raise exception 'view_session_required' using errcode='42501';
  end if;
  return housing_private.housing_new_transactions_internal(p_district,p_business_area,p_community,p_after_date,p_after_id,p_page_size);
end;
$function$;

CREATE OR REPLACE FUNCTION public.housing_view_community(p_district text, p_business_area text, p_community text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=housing_private.verified_uid(); v_cid bigint; v_token housing_private.paid_tokens;
  receipt housing_private.view_receipts; v_rows jsonb; v_free boolean; v_charged boolean:=false;
begin
  if not housing_private.check_read_limit(v_uid) then return jsonb_build_object('error','rate_limited'); end if;
  if p_request_id is null then return jsonb_build_object('error','invalid_request_id'); end if;
  select id into v_cid from housing_private.communities
    where district=p_district and business_area=p_business_area and community=p_community;
  if v_cid is null or not exists(select 1 from housing_private.transactions where community_id=v_cid and sale_date >= date '2026-01-02')
    then return jsonb_build_object('error','no_new_data'); end if;
  insert into housing_private.accounts values(v_uid) on conflict do nothing;
  perform 1 from housing_private.accounts where user_id=v_uid for update;
  v_free:=housing_private.is_super_admin(v_uid);
  if not v_free then
    select * into receipt from housing_private.view_receipts where user_id=v_uid and request_id=p_request_id;
    if found then
      if receipt.community_id<>v_cid then return jsonb_build_object('error','view_scope_mismatch'); end if;
      if receipt.created_at<=now()-interval '10 minutes' then return jsonb_build_object('error','view_retry_expired'); end if;
      select * into v_token from housing_private.paid_tokens where id=receipt.token_id and redeemed_by=v_uid and revoked_at is null and expires_at>now() for update;
      if not found then return jsonb_build_object('error','community_locked'); end if;
    else
      select * into v_token from housing_private.paid_tokens where redeemed_by=v_uid and revoked_at is null and expires_at>now()
        and (max_views is null or used_views<max_views)
        order by (max_views is null) desc,expires_at,id limit 1 for update;
      if not found then return jsonb_build_object('error',case when housing_private.paid_until(v_uid) is null then 'community_locked' else 'view_quota_exhausted' end); end if;
      insert into housing_private.view_receipts(user_id,request_id,community_id,token_id) values(v_uid,p_request_id,v_cid,v_token.id);
      update housing_private.paid_tokens set used_views=used_views+1 where id=v_token.id;
      v_charged:=v_token.max_views is not null;
    end if;
  end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sale_date,t.id),'[]'::jsonb) into v_rows from (
    select id,sale_date,area,unit_price,sale_price,listing_price,
      case when listing_price>0 then listing_price*10000/area end as listing_unit_price,
      layout,rooms,orientation,floor,cycle_days,discount_rate
    from housing_private.transactions where community_id=v_cid and sale_date >= date '2026-01-02'
  ) t;
  return jsonb_build_object('transactions',v_rows,'charged',v_charged,'access',public.housing_access());
end;
$function$;
