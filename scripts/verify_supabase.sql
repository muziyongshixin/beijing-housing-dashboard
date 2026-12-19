-- Live RPC smoke test. All synthetic accounts, claims and tokens are rolled back.
-- Never substitute a real user id/email. Does not validate email delivery/concurrency.
begin;
set local statement_timeout = '30s';
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('de1de1de-0000-4000-8000-000000000001','housing-qa-one@example.invalid',now(),false),
       ('de1de1de-0000-4000-8000-000000000002','housing-qa-two@example.invalid',now(),false);
create temporary table housing_qa_communities as
select row_number() over(order by c.id) as n,c.district,c.business_area,c.community
from housing_private.communities c
where exists(select 1 from housing_private.transactions t where t.community_id=c.id and t.sale_date >= date '2026-01-02')
order by c.id limit 3;
grant select on housing_qa_communities to authenticated;
insert into housing_private.paid_tokens(order_ref,token_hash,duration_days,redeem_before,intended_user_id)
values ('ROLLBACK-ONLY-HOUSING-QA',encode(sha256(convert_to(repeat('rollback-test-only-',4),'UTF8')),'hex'),1,
now()+interval '1 day','de1de1de-0000-4000-8000-000000000001');
insert into housing_private.accounts(user_id) values ('de1de1de-0000-4000-8000-000000000001');
insert into housing_private.trial_unlocks(user_id,community_id)
select 'de1de1de-0000-4000-8000-000000000001',c.id from housing_private.communities c
join housing_qa_communities q using(district,business_area,community) where q.n=1;
set local role authenticated;
do $$
declare c record; r jsonb; before_exp text; after_exp text;
begin
  perform set_config('request.jwt.claim.sub','de1de1de-0000-4000-8000-000000000001',true);
  assert public.housing_access()->>'tier'='registered';
  assert public.housing_access()->>'free_through'='2026-01-01';
  assert public.housing_access()->>'paid_from'='2026-01-02';
  assert jsonb_array_length(public.housing_access()->'trial_communities')=0;
  assert (select count(*) from housing_qa_communities)=3;
  for c in select * from housing_qa_communities order by n loop
    r:=public.housing_claim_trial(c.district,c.business_area,c.community);
    assert r->>'code'='paid_required';
    r:=public.housing_view_community(c.district,c.business_area,c.community,gen_random_uuid());
    assert r->>'error'='community_locked';
    begin
      perform public.housing_new_transactions(c.district,c.business_area,c.community);
      raise exception 'unpaid read succeeded';
    exception when insufficient_privilege then null;
    end;
  end loop;
  r:=public.housing_redeem(repeat('rollback-test-only-',4));
  assert (r->>'ok')::boolean;
  before_exp:=r->'access'->>'expires_at';
  r:=public.housing_redeem(repeat('rollback-test-only-',4));
  after_exp:=r->'access'->>'expires_at';
  assert before_exp=after_exp;
  assert public.housing_access()->>'tier'='paid';
  for c in select * from housing_qa_communities order by n loop
    r:=public.housing_view_community(c.district,c.business_area,c.community,gen_random_uuid());
    assert jsonb_array_length(r->'transactions')>0;
    assert r->'transactions'->0->>'sale_date'>='2026-01-02';
    r:=public.housing_new_transactions(c.district,c.business_area,c.community,null,null,1);
    assert jsonb_array_length(r->'transactions')=1;
    assert r->'transactions'->0->>'sale_date'>='2026-01-02';
  end loop;
  perform set_config('request.jwt.claim.sub','de1de1de-0000-4000-8000-000000000002',true);
  assert public.housing_redeem(repeat('rollback-test-only-',4))->>'code'='invalid_token';
  begin
    perform 1 from housing_private.transactions limit 1;
    raise exception 'private table unexpectedly readable';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update housing_private.paid_tokens set revoked_at=now() where order_ref='ROLLBACK-ONLY-HOUSING-QA';
set local role authenticated;
do $$
declare c record;
begin
  perform set_config('request.jwt.claim.sub','de1de1de-0000-4000-8000-000000000001',true);
  assert public.housing_access()->>'tier'='registered';
  select * into c from housing_qa_communities where n=3;
  begin
    perform public.housing_new_transactions(c.district,c.business_area,c.community);
    raise exception 'revoked entitlement unexpectedly readable';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
select 'cloud RPC assertions passed; all test writes rolled back' as result;
