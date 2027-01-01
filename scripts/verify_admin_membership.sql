-- Only synthetic identities. All membership, receipt and audit writes roll back.
begin;
set local statement_timeout='35s';
set local lock_timeout='5s';
set local plpgsql.check_asserts=on;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
  ('bfa17201-0000-4000-8000-000000000011','member-admin-qa@example.invalid',now(),false),
  ('bfa17201-0000-4000-8000-000000000012','member-buyer-qa@example.invalid',now(),false);
insert into housing_private.super_admins(user_id) values('bfa17201-0000-4000-8000-000000000011');
create temporary table member_sample as
  select c.district,c.business_area,c.community from housing_private.communities c
  where exists(select 1 from housing_private.transactions where community_id=c.id and sale_date>=date '2026-01-02')
  order by c.id limit 1;
grant select on member_sample to authenticated;
set local role authenticated;
do $test$
declare
  admin_id text:='bfa17201-0000-4000-8000-000000000011';
  buyer_id text:='bfa17201-0000-4000-8000-000000000012';
  address text:='member-buyer-qa@example.invalid';
  grant_request uuid:=gen_random_uuid();
  receipt uuid:=gen_random_uuid();
  a jsonb; b jsonb; c record; v text;
begin
  perform set_config('request.jwt.claim.sub',buyer_id,true);
  begin
    perform public.housing_admin_member(address);
    raise exception 'ordinary account accessed admin lookup';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',admin_id,true);
  a:=public.housing_admin_member(address);
  assert a->>'active_count'='0';
  v:=a->>'version';
  a:=public.housing_admin_member(address,'reset',v,grant_request,7,1);
  assert a->>'remaining_views'='1';
  perform set_config('request.jwt.claim.sub',buyer_id,true);
  assert public.housing_access()->>'remaining_views'='1';
  assert public.housing_bj_summary('city')?'snapshot';
  select * into strict c from member_sample;
  b:=public.housing_view_community(c.district,c.business_area,c.community,receipt);
  assert b->>'charged'='true' and b->'access'->>'remaining_views'='0';
  perform set_config('request.jwt.claim.sub',admin_id,true);
  b:=public.housing_admin_member(address,'reset',v,grant_request,7,1);
  assert b->>'replayed'='true' and b->>'remaining_views'='0';
  assert public.housing_admin_member(address,'cancel',a->>'version',gen_random_uuid())->>'error'='membership_changed';
  b:=public.housing_admin_member(address,'refill',b->>'version',gen_random_uuid());
  assert b->>'remaining_views'='1' and b->>'expires_at'=a->>'expires_at';
  b:=public.housing_admin_member(address,'reset',b->>'version',gen_random_uuid(),30,null,true);
  assert b->>'active_count'='1' and b->>'unlimited_views'='true';
  perform set_config('request.jwt.claim.sub',buyer_id,true);
  assert public.housing_access()->>'unlimited_views'='true';
  assert public.housing_validate_views(null,receipt)->>'community_valid'='false';
  perform set_config('request.jwt.claim.sub',admin_id,true);
  b:=public.housing_admin_member(address,'cancel',b->>'version',gen_random_uuid());
  assert b->>'active_count'='0' and b->>'pending_count'='0';
  perform set_config('request.jwt.claim.sub',buyer_id,true);
  assert public.housing_access()->>'tier'='registered';
  assert public.housing_view_community(c.district,c.business_area,c.community,receipt)->>'error'='community_locked';
  begin
    perform public.housing_bj_summary('city');
    raise exception 'cancelled member read current summary';
  exception when insufficient_privilege then null; end;
end $test$;
reset role;
do $audit$
begin
  assert (select count(*) from housing_private.membership_changes
    where actor_id='bfa17201-0000-4000-8000-000000000011' and user_id='bfa17201-0000-4000-8000-000000000012')=4;
end $audit$;
rollback;
select 'admin_membership_checks_passed' as result;
