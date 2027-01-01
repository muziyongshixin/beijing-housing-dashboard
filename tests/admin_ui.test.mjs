import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const html=await readFile(new URL('../static/admin.html',import.meta.url),'utf8'),script=await readFile(new URL('../static/admin.js',import.meta.url),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
function fixture({logged=true,admin=true,issue,manage}={}){
  const d=new JSDOM(html,{url:'http://localhost/admin.html',runScripts:'outside-only'}),w=d.window,q=id=>w.document.getElementById(id),calls=[];let authChange;
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.HousingCloud={client:{auth:{getSession:async()=>({data:{session:logged?{user:{email:'test@example.test'}}:null}}),onAuthStateChange:fn=>authChange=fn,signOut:async()=>{}}},rpc:async(name,args)=>{
    if(name==='housing_admin_member'){calls.push({name,args});return manage(args);}
    calls.push({name,args});if(name==='housing_admin_access')return{is_admin:admin};if(name==='housing_admin_cache')return{settings:{ttl_seconds:3600,budget_bytes:10485760},payload_bytes:2048,physical_bytes:4096,database_bytes:8192,revision:7,entries:[{cache_key:'a'.repeat(64),public_version:1,private_version:2,algorithm_version:3,params:{window:6},payload_bytes:1024,hits:2,last_access_at:'2026-09-22T00:00:00Z',expires_at:'2026-09-22T01:00:00Z'}]};if(issue)return issue(args);
    return{ok:true,email:args.p_email,order_ref:args.p_order_ref,duration_days:args.p_duration_days,max_views:args.p_max_views,redeem_before:'2026-10-17'};
  }};
  w.eval(script);return{d,w,q,calls,logout:()=>authChange('SIGNED_OUT'),fill:()=>{q('recipientEmail').value='buyer@example.test';q('issueConfirm').checked=true;},submit:()=>q('issueForm').onsubmit({preventDefault(){}})};
}
test('admin page starts locked; logged-out and ordinary users cannot use issuance',async()=>{
  for(const options of [{logged:false},{admin:false}]){const f=fixture(options);try{assert.equal(f.q('adminPanel').hidden,true);await tick();assert.equal(f.q('adminPanel').hidden,true);f.fill();await f.submit();assert.equal(f.calls.filter(x=>x.name==='housing_admin_issue').length,0);}finally{f.d.window.close();}}
});
test('verified admin issues bounded code without persisting token, duplicate click blocked',async()=>{
  const f=fixture();try{await tick();assert.equal(f.q('adminPanel').hidden,false);f.fill();f.q('maxViews').value='200';await f.submit();
    const c=f.calls.find(x=>x.name==='housing_admin_issue');assert.equal(c.args.p_max_views,200);assert.match(c.args.p_token,/^bj_[A-Za-z0-9_-]{43}$/);assert.equal(f.q('issuedCode').value,c.args.p_token);
    assert.equal(f.q('issuedResult').hidden,false);assert.equal(f.w.localStorage.length,0);assert.equal(f.w.sessionStorage.length,0);
    f.logout();assert.equal(f.q('adminPanel').hidden,true);assert.equal(f.q('issuedCode').value,'');assert.equal(f.q('recipientEmail').value,'');
  }finally{f.d.window.close();}
});
test('network retry keeps exact code/order; a late success after logout is discarded',async()=>{
  let attempt=0,release;const f=fixture({issue:async args=>{if(++attempt===1)throw Error('network');return new Promise(r=>release=()=>r({ok:true,email:args.p_email,order_ref:args.p_order_ref,duration_days:30,max_views:100,redeem_before:'2026-10-17'}));}});
  try{await tick();f.fill();await f.submit();assert.match(f.q('issueButton').textContent,/重试/);const retry=f.submit();await tick();
    const calls=f.calls.filter(x=>x.name==='housing_admin_issue');assert.deepEqual(calls[0].args,calls[1].args);f.logout();release();await retry;assert.equal(f.q('issuedCode').value,'');assert.equal(f.q('adminPanel').hidden,true);
  }finally{f.d.window.close();}
});
test('admin page contains no analytics, user metadata grant, or third-party scripts',()=>{
  const d=new JSDOM(html);try{assert.deepEqual([...d.window.document.scripts].map(s=>s.getAttribute('src')),['./cloud.js','./admin.js']);assert.match(d.window.document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,/script-src 'self'/);assert.doesNotMatch(script,/@qq\.com|user_metadata|service_role/);}finally{d.window.close();}
});
test('cache controls are admin-only, render metadata, and use explicit server actions',async()=>{
  const f=fixture();try{await tick();assert.equal(f.q('cacheStats').hidden,true);f.q('cacheRefresh').click();await tick();assert.match(f.q('cachePayloadBytes').textContent,/2.0 KiB/);assert.equal(f.q('cacheEntries').querySelectorAll('.cache-delete').length,1);
    f.q('cacheTtl').value='7200';f.q('cacheBudget').value='12';f.q('cacheSettings').onsubmit({preventDefault(){}});await tick();const setting=f.calls.find(x=>x.name==='housing_admin_cache'&&x.args.p_action==='settings');assert.equal(setting.args.p_ttl,7200);assert.equal(setting.args.p_budget,12582912);
    f.w.confirm=()=>true;f.q('cacheEntries').querySelector('.cache-delete').click();await tick();assert.equal(f.calls.some(x=>x.name==='housing_admin_cache'&&x.args.p_action==='delete'),true);f.logout();assert.equal(f.q('cacheStats').hidden,true);assert.equal(f.q('cacheEntries').textContent.includes('已清除'),true);
  }finally{f.d.window.close();}
});

const memberData=(overrides={})=>({
  ok:true,email:'buyer@example.test',version:'a'.repeat(64),active_count:1,pending_count:1,
  remaining_views:96,metered_used:4,unlimited_views:false,expires_at:'2027-01-14T23:35:00Z',
  plans:[{duration_days:30,max_views:100,used_views:4,expires_at:'2027-01-14T23:35:00Z'}],
  history:[],...overrides
});
const noPlan={active_count:0,plans:[],remaining_views:0,expires_at:null,metered_used:0};
function lookup(f,email='Buyer@example.test'){
  f.q('memberEmail').value=email;
  f.q('memberEmail').dispatchEvent(new f.w.Event('input'));
  return f.q('memberLookup').onsubmit({preventDefault(){}});
}
const writes=f=>f.calls.filter(x=>x.name==='housing_admin_member'&&x.args.p_action!=='lookup').map(x=>x.args);
const submitChange=f=>f.q('changeForm').onsubmit({preventDefault(){}});
test('non-admin lookup stays locked and protected accounts have no mutation actions',async()=>{
  for (const options of [{logged:false},{admin:false}]){
    const f=fixture(options);
    try{
      await tick();await lookup(f);f.q('memberReset').click();await submitChange(f);
      assert.equal(f.calls.some(c=>c.name==='housing_admin_member'),false);
    }finally{f.d.window.close();}
  }
  const f=fixture({manage:async()=>memberData({protected:true})});
  try{
    await tick();await lookup(f);
    assert.equal(f.q('memberActions').hidden,true);
    for(const name of ['memberReset','memberRefill','memberCancel'])f.q(name).click();
    assert.ok(!f.q('memberDialog').open);
    assert.deepEqual(writes(f),[]);
  }finally{f.d.window.close();}
});
test('membership lookup is exact, renders safe text, and stale results cannot select a new recipient',async()=>{
  let release;
  const f=fixture({manage:({p_email})=>p_email==='old@example.test'?new Promise(resolve=>release=resolve):
    memberData({history:[{action:'reset',created_at:'2027-01-01',note:'<img src=x onerror=alert(1)>'}]})});
  const {q,w}=f;
  try{
    await tick();
    const first=lookup(f,'old@example.test');
    await lookup(f);
    release(memberData({email:'old@example.test'}));await first;
    assert.equal(q('memberResult').hidden,false);
    assert.equal(q('memberAccount').textContent,'buyer@example.test');
    assert.equal(q('memberBalance').textContent,'96 次');
    assert.match(q('memberExpiry').textContent,/01.15.*07:35/);
    assert.equal(q('changeList').querySelector('img'),null);
    assert.match(q('changeList').textContent,/<img/);
    q('memberReset').click();
    q('changeBack').click();
    assert.equal(q('memberDialog').open,false);
    q('memberEmail').value='new@example.test';
    q('memberEmail').dispatchEvent(new w.Event('input'));
    assert.equal(q('memberResult').hidden,true);
    assert.equal(q('memberAccount').textContent,'');
    q('memberCancel').click();
    await submitChange(f);assert.deepEqual(writes(f),[]);
    assert.equal(w.localStorage.length+w.sessionStorage.length,0);
  }finally{f.d.window.close();}
});
test('direct setup requires explicit limits and confirmation, shows current account and rejects duplicate clicks',async()=>{
  let resolve;
  const f=fixture({manage:args=>args.p_action==='lookup'?memberData({...noPlan,pending_count:0}):
    new Promise(done=>resolve=done)});
  const {q,w}=f;
  try{
    await tick();await lookup(f);
    assert.equal(q('memberReset').textContent,'直接开通会员');
    assert.equal(q('memberCancel').hidden,true);
    q('memberReset').click();
    assert.equal(q('changeEmail').textContent,'buyer@example.test');
    q('changeDays').value='0';await submitChange(f);assert.equal(writes(f).length,0);
    q('changeDays').value='45';
    q('changeViews').value='999';
    q('changeNote').value='测试修改';
    q('changeViews').dispatchEvent(new w.Event('input',{bubbles:true}));
    assert.match(q('changeImpact').textContent,/45 天.*999 次/);
    const pending=submitChange(f);
    await submitChange(f);
    assert.equal(writes(f).length,1);
    const r=writes(f)[0];
    assert.match(r.p_request_id,/^[a-f0-9-]{36}$/i);
    assert.deepEqual({...r},{p_action:'reset',p_duration_days:45,p_max_views:999,p_unlimited:false,
      p_expected_version:'a'.repeat(64),p_email:'buyer@example.test',p_note:'测试修改',p_request_id:r.p_request_id});
    resolve(memberData({remaining_views:999}));await pending;
    assert.equal(q('memberBalance').textContent,'999 次');
    assert.equal(q('memberDialog').open,false);
    assert.equal(q('changeNote').value,'');
    q('memberReset').click();q('changeUnlimited').click();
    assert.equal(q('changeViews').disabled,true);
    const unlimited=submitChange(f);
    assert.equal(writes(f)[1].p_max_views,null);
    assert.equal(writes(f)[1].p_unlimited,true);
    resolve(memberData({unlimited_views:true,remaining_views:null}));await unlimited;
    assert.match(q('memberBalance').textContent,/不限/);
  }finally{f.d.window.close();}
});
test('refill and cancel are separate confirmed actions and pending codes are opt-in',async()=>{
  const f=fixture({manage:async a=>a.p_action==='cancel'?memberData({...noPlan,pending_count:0}):memberData()});
  const {q}=f;
  try{
    await tick();await lookup(f);
    q('memberRefill').click();
    assert.match(q('changeImpact').textContent,/4 次.*到期时间不变/);
    assert.equal(q('resetOptions').hidden,true);
    await submitChange(f);
    assert.equal(writes(f)[0].p_action,'refill');
    assert.equal('p_duration_days' in writes(f)[0],false);
    q('memberCancel').click();
    assert.match(q('changeImpact').textContent,/保留 1 张/);
    assert.equal(q('changePending').checked,false);
    q('changePending').click();
    assert.match(q('changeImpact').textContent,/作废该账号的 1 张/);
    assert.equal(writes(f).length,1);
    await submitChange(f);
    assert.equal(writes(f)[1].p_action,'cancel');
    assert.equal(writes(f)[1].p_revoke_pending,true);
    assert.equal(q('memberState').textContent,'普通账号');
    assert.equal(q('memberCancel').hidden,true);
  }finally{f.d.window.close();}
});
test('unknown network outcomes preserve the request for retry; account changes discard all private state',async()=>{
  let attempt=0,release;
  const f=fixture({manage:async a=>{
    if(a.p_action==='lookup')return memberData();
    if(++attempt===1)throw Error('network');
    return new Promise(resolve=>release=resolve);
  }});
  const {q}=f;
  try{
    await tick();await lookup(f);q('memberCancel').click();q('changeNote').value='private note';
    await submitChange(f);
    assert.match(q('changeStatus').textContent,/无法确认/);
    assert.ok(q('changeFields').disabled);
    const replay=submitChange(f);
    assert.deepEqual(writes(f)[0],writes(f)[1]);
    assert.equal(writes(f)[0].p_revoke_pending,false);
    f.logout();release(memberData({replayed:true}));await replay;
    assert.equal(q('adminPanel').hidden,true);
    assert.equal(q('memberDialog').open,false);
    for(const id of ['changeEmail','memberAccount','memberStatus','planList','changeList'])assert.equal(q(id).textContent,'');
    assert.equal(q('changeNote').value+q('memberEmail').value,'');
  }finally{f.d.window.close();}
});
test('membership changes require fresh lookup on stale data or revoked admin access',async()=>{
  for(const error of ['membership_changed','admin_required']){
    const f=fixture({manage:async a=>{if(a.p_action!=='lookup')throw Error(error);return memberData();}});
    try{
      await tick();await lookup(f);
      f.q('memberReset').click();await submitChange(f);
      assert.equal(f.q('memberResult').hidden,true);
      assert.ok(!f.q('memberDialog').open);
      if(error==='membership_changed')assert.match(f.q('memberStatus').textContent,/重新查询/);
      else assert.equal(f.q('adminPanel').hidden,true);
      await submitChange(f);assert.equal(writes(f).length,1);
    }finally{f.d.window.close();}
  }
});
test('issuing for the selected account refreshes its pending count, voiding it clears the visible code',async()=>{
  let sent=false;
  const f=fixture({
    issue:a=>{sent=true;return {ok:true,email:a.p_email,order_ref:a.p_order_ref,duration_days:30,max_views:100,redeem_before:'2027-01-31'};},
    manage:async a=>memberData({...noPlan,pending_count:sent&&a.p_action==='lookup'?1:0})
  });
  try{
    await tick();await lookup(f);
    assert.equal(f.q('memberCancel').hidden,true);
    f.fill();await f.submit();await tick();
    assert.ok(f.q('issuedCode').value);
    assert.equal(f.q('memberPending').textContent,'1 张');
    assert.equal(f.q('memberCancel').textContent,'作废待兑换码');
    f.q('memberCancel').click();
    assert.equal(f.q('pendingOption').hidden,true);
    assert.match(f.q('changeImpact').textContent,/作废.*1 张/);
    await submitChange(f);
    assert.equal(writes(f)[0].p_revoke_pending,true);
    assert.equal(f.q('issuedCode').value,'');
    assert.equal(f.q('issuedResult').hidden,true);
    assert.equal(f.q('issueFields').disabled,false);
  }finally{f.d.window.close();}
});
