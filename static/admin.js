/* No admin email allowlist, service-role credential, analytics, or persisted codes. */
(() => {
  const $=id=>document.getElementById(id),cloud=window.HousingCloud;
  let epoch=0,authorized=false,busy=false,pending=null,checking=false;
  let knownAuthIdentity=cloud?.sessionStore?.identity(),checkAgain=false,activityUntil=Date.now()+60000;
  ['pointerdown','keydown'].forEach(event=>document.addEventListener(event,()=>{activityUntil=Date.now()+60000;},{passive:true}));
  const errors={admin_required:'无权访问。此页面仅允许超级管理员使用。',verified_email_required:'请先回首页验证邮箱登录。',recipient_not_verified:'该用户尚未注册或未验证邮箱，请先让对方完成邮箱验证。',order_conflict:'订单编号已存在且参数不同，或已撤销。请核对原订单，不要重复发码。',invalid_issue_parameters:'请检查邮箱、有效天数、次数及订单编号。',rate_limited:'操作频繁，请稍后重试。'};
  const message=e=>errors[e.message]||'请求未完成。请检查网络后重试；相同订单重试不会重复发码。';
  let cacheLoading=false;
  const bytes=n=>{n=Number(n);if(!Number.isFinite(n))return'—';const u=['B','KiB','MiB','GiB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++;}return`${n.toFixed(i?1:0)} ${u[i]}`;};
  const text=v=>String(v??'—').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&gt;','>':'&gt;','"':'&quot;'}[c]));
  function clearCache(){cacheLoading=false;$('cacheStatus').textContent='';$('cacheStats').hidden=true;$('cacheEntries').innerHTML='<tr><td colspan="6" class="muted">缓存数据已清除，等待重新核验权限。</td></tr>';$('cacheTtl').value='';$('cacheBudget').value='';['cacheRefresh','cacheCleanup','cacheSaveSettings'].forEach(id=>$(id).disabled=false);}
  function clearIssue(){
    pending=null;$('issuedCode').value='';$('issuedSummary').textContent='';$('issuedResult').hidden=true;
    $('recipientEmail').value='';$('issueConfirm').checked=false;$('issueFields').disabled=false;
    $('issueButton').disabled=false;$('issueButton').textContent='生成兑换码';$('orderRef').value='';$('issueStatus').textContent='';
  }
  function deny(text){epoch++;authorized=false;busy=false;clearIssue();clearCache();clearMember(true);$('adminPanel').hidden=true;$('adminGate').hidden=false;$('gateMessage').textContent=text;}
  function freshOrder(){$('orderRef').value=`WEB-${crypto.randomUUID()}`;}
  function renderCache(data){if(!authorized)return;const settings=data.settings||{};$('cachePayloadBytes').textContent=bytes(data.payload_bytes);$('cachePhysicalBytes').textContent=bytes(data.physical_bytes);$('cacheDatabaseBytes').textContent=bytes(data.database_bytes);$('cacheRevision').textContent=data.revision??'—';$('cacheStats').hidden=false;$('cacheTtl').value=settings.ttl_seconds??'';$('cacheBudget').value=Number.isFinite(Number(settings.budget_bytes))?Math.max(1,Math.round(Number(settings.budget_bytes)/1048576)):'';const entries=Array.isArray(data.entries)?data.entries:[];$('cacheEntries').innerHTML=entries.length?entries.map(row=>`<tr><td><code title="${text(row.cache_key)}">${text(String(row.cache_key||'').slice(0,12))}…</code></td><td><small>公 ${text(row.public_version)} · 私 ${text(row.private_version)} · 算 ${text(row.algorithm_version)}</small><br><small>${text(JSON.stringify(row.params||{}))}</small></td><td>${bytes(row.payload_bytes)}</td><td>${text(row.hits??0)}</td><td><small>${text(row.last_access_at||'—')}</small><br><small>到期 ${text(row.expires_at||'—')}</small></td><td><button type="button" class="cache-delete quiet" data-key="${text(row.cache_key)}">删除</button></td></tr>`).join(''):'<tr><td colspan="6" class="muted">当前没有缓存条目。</td></tr>';$('cacheEntries').querySelectorAll('.cache-delete').forEach(button=>button.onclick=()=>deleteCache(button.dataset.key));}
  async function cacheRequest(action='list',extra={}){if(!authorized||cacheLoading)return;const e=epoch;cacheLoading=true;['cacheRefresh','cacheCleanup','cacheSaveSettings'].forEach(id=>$(id).disabled=true);$('cacheStatus').textContent=action==='list'?'正在读取缓存元数据…':'正在提交缓存管理操作…';try{const data=await cloud.rpc('housing_admin_cache',{p_action:action,...extra});if(e!==epoch||!authorized)return;if(data?.error)throw Error(data.error);renderCache(data);$('cacheStatus').textContent=action==='expired'?`已请求清理过期条目${data.deleted!=null?`：删除 ${data.deleted} 条`:'。'}`:action==='delete'?`已请求删除缓存条目${data.deleted!=null?`：删除 ${data.deleted} 条`:'。'}`:action==='settings'?'缓存设置已保存。':'缓存元数据已刷新。';}catch(err){if(e!==epoch||!authorized)return;if(/admin_required|verified_email_required/.test(err.message)){deny(message(err));return;}$('cacheStatus').textContent='缓存操作未完成；请检查网络后刷新确认。无法仅凭网络失败判断服务端是否已执行。';}finally{if(e===epoch&&authorized){cacheLoading=false;['cacheRefresh','cacheCleanup','cacheSaveSettings'].forEach(id=>$(id).disabled=false);}}}
  async function deleteCache(key){if(!authorized||!key)return;if(!window.confirm('删除此缓存条目？正在处理的短暂重试可能会保留。'))return;await cacheRequest('delete',{p_key:key});}
  async function check(){if(checking){checkAgain=true;return;}checking=true;const e=epoch;
    try{if(!cloud)throw Error('service_unavailable');const {data:{session},error}=await cloud.client.auth.getSession();if(error)throw error;if(e!==epoch)return;
      if(!session){deny('请先在首页完成邮箱登录，再打开此页。');return;}
      const access=await cloud.rpc('housing_admin_access');if(e!==epoch)return;
      if(cloud.sessionStore&&!cloud.sessionStore.isCurrent(session)){deny('登录已过期，请回首页重新验证。');return;}
      if(!access.is_admin){deny(errors.admin_required);return;}
      if(!document.hidden&&Date.now()<activityUntil)cloud.sessionStore?.touch();knownAuthIdentity=cloud.sessionStore?.identity();
      authorized=true;$('adminGate').hidden=true;$('adminPanel').hidden=false;
      if(!$('orderRef').value)freshOrder();
    }catch(err){if(e===epoch)deny(message(err));}finally{checking=false;if(checkAgain){checkAgain=false;void check();}}}
  function params(){return{p_email:$('recipientEmail').value.trim().toLowerCase(),p_order_ref:$('orderRef').value.trim(),p_duration_days:Number($('durationDays').value),p_redeem_days:Number($('redeemDays').value),p_max_views:$('unlimitedViews').checked?null:Number($('maxViews').value)};}
  function randomCode(){const bytes=crypto.getRandomValues(new Uint8Array(32));return 'bj_'+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  $('unlimitedViews').onchange=()=>{$('maxViews').disabled=$('unlimitedViews').checked;$('maxViews').required=!$('unlimitedViews').checked;};
  $('issueForm').onsubmit=async ev=>{ev.preventDefault();if(!authorized||busy||!$('issueForm').reportValidity())return;const e=epoch,p=params();
    if(pending&&JSON.stringify(p)!==JSON.stringify(pending.params)){$('issueStatus').textContent='上次发码结果尚未确认，请先使用原参数重试。';return;}
    if(!pending)pending={params:p,token:randomCode()};busy=true;$('issueFields').disabled=true;$('issueButton').disabled=true;$('issueStatus').textContent='正在核验管理员身份并生成账号绑定兑换码…';
    try{const r=await cloud.rpc('housing_admin_issue',{...pending.params,p_token:pending.token});if(e!==epoch||!authorized)return;
      if(!r.ok)throw Error(r.error||'issue_failed');$('issuedCode').value=pending.token;
      $('issuedSummary').textContent=`${r.email} · ${r.duration_days} 天 · ${r.max_views==null?'不限次数':r.max_views+' 次'} · 需在 ${new Date(r.redeem_before).toLocaleString('zh-CN')} 前兑换 · ${r.order_ref}`;
      $('issuedResult').hidden=false;$('issueStatus').textContent='已生成。请复制并私聊交付，不要公开发送。';
      if(member?.email===r.email&&!dialog.open)void lookupMember();
    }catch(err){if(e!==epoch)return;if(/admin_required|verified_email_required/.test(err.message)){deny(message(err));return;}
      $('issueStatus').textContent=message(err);if(errors[err.message]){pending=null;$('issueFields').disabled=false;} // definite validation rejection
    }finally{if(e===epoch){busy=false;$('issueButton').disabled=!$('issuedResult').hidden;$('issueButton').textContent=pending&&$('issuedResult').hidden?'重试同一订单（不重复发码）':'生成兑换码';}}};
  $('copyCode').onclick=async()=>{if(!authorized||!$('issuedCode').value)return;const e=epoch;try{await navigator.clipboard.writeText($('issuedCode').value);if(e===epoch)$('issueStatus').textContent='已复制，请仅交付给指定用户。';}catch{if(e===epoch){$('issuedCode').select();$('issueStatus').textContent='无法自动复制，已选中，请手动复制。';}}};
  $('newIssue').onclick=()=>{clearIssue();freshOrder();};
  $('cacheRefresh').onclick=()=>cacheRequest();$('cacheCleanup').onclick=()=>cacheRequest('expired');$('cacheSettings').onsubmit=event=>{event.preventDefault();if(!$('cacheSettings').reportValidity())return;cacheRequest('settings',{p_ttl:Number($('cacheTtl').value),p_budget:Math.round(Number($('cacheBudget').value)*1048576)});};
  // All member and confirmation state is local to this page and auth epoch.
  let member=null, lookupTicket=0, changeAction='', saving=false, retryChange=null;
  const memberErrors={
    invalid_membership_parameters:'请核对有效天数、查看次数和操作内容。',
    protected_account:'超级管理员账号不支持修改会员权益。',
    membership_changed:'账号权益已变化，请重新查询后核对。',
    membership_request_conflict:'操作编号已被使用，请重新查询后核对。',
    no_active_membership:'该账号已没有可取消的权益，请重新查询。',
    no_used_views:'没有可恢复的次数，请重新查询。'
  };
  const dateFormat=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  const localDate=value=>value?dateFormat.format(new Date(value)):'—';
  const accountInput=()=>$('memberEmail').value.trim().toLowerCase();
  const memberError=err=>memberErrors[err.message]||errors[err.message];
  const dialog=$('memberDialog');
  function closeChange(){
    if(dialog.open)dialog.close();
    changeAction='';saving=false;retryChange=null;
    $('changeForm').reset();
    $('changeFields').disabled=$('changeSubmit').disabled=$('changeBack').disabled=false;
    for(const id of ['changeTitle','changeEmail','changeCurrent','changeImpact','changeStatus','pendingLabel'])$(id).textContent='';
  }
  function clearMember(clearEmail=false){
    lookupTicket++;member=null;closeChange();
    if(clearEmail)$('memberEmail').value='';
    $('memberSearch').disabled=false;
    $('memberSearch').textContent='查询会员';
    $('memberResult').hidden=true;
    $('memberLog').open=false;
    for(const id of ['memberStatus','memberAccount','memberState','memberBalance','memberExpiry',
      'memberPlans','memberPending','memberHint','planList','changeList'])$(id).textContent='';
  }
  function memberFailure(err){
    if(/admin_required|verified_email_required/.test(err.message)){
      deny(message(err));return true;
    }
    return false;
  }
  function listLines(id,lines){
    $(id).replaceChildren(...lines.map(line=>{
      const node=document.createElement('p');
      node.textContent=line;
      return node;
    }));
  }
  function renderMember(data){
    const {active_count:active,pending_count:pendingCount,remaining_views:left,protected:locked,
      unlimited_views:unlimited,metered_used:used,plans,history}=data;
    member=data;
    $('memberAccount').textContent=data.email;
    $('memberState').textContent=locked?'超级管理员':!active?'普通账号':unlimited?'不限次会员':left?'按次会员':'次数已用完';
    $('memberState').classList.toggle('inactive',!locked&&(!active||!unlimited&&!left));
    $('memberBalance').textContent=locked||unlimited?'不限次数':active?left+' 次':'—';
    $('memberExpiry').textContent=localDate(data.expires_at);
    $('memberPlans').textContent=active+' 份';
    $('memberPending').textContent=pendingCount+' 张';
    $('memberHint').textContent=locked?'超级管理员的权限由系统单独管理，此处仅可查看。':
      !active?'直接开通后立即生效，账号无需输入兑换码。':
      active>1?'该账号有多份权益。重置和取消会处理全部有效权益，请先核对下方明细。':
      unlimited?'当前权益不限次数。重置会员可修改有效期或切换为按次会员。':
      '已使用 '+used+' 次，共 '+plans[0].max_views+' 次。恢复次数会保留原到期时间。';
    $('memberActions').hidden=locked;
    $('memberReset').textContent=active?'重置会员':'直接开通会员';
    $('memberRefill').hidden=!active||!plans.some(p=>p.max_views!=null);
    $('memberRefill').disabled=!used;
    $('memberCancel').hidden=!active&&!pendingCount;
    $('memberCancel').textContent=active?'取消会员':'作废待兑换码';
    listLines('planList',plans.map((p,i)=>'权益 '+(i+1)+' · '+(p.max_views==null?'不限次数':
      '已用 '+p.used_views+' / '+p.max_views+' 次')+' · '+localDate(p.expires_at)+' 到期'));
    listLines('changeList',history.map(r=>{
      let label;
      if(r.action==='reset')label=(r.prior_count?'重置':'开通')+'会员 · '+r.days+' 天，'+(r.views==null?'不限次数':r.views+' 次');
      else if(r.action==='refill')label='恢复 '+r.restored+' 次';
      else label=[r.prior_count?'取消会员':'',r.voided?'作废 '+r.voided+' 张待兑换码':''].filter(Boolean).join('，');
      return localDate(r.created_at)+' · '+label+(r.note?' · '+r.note:'');
    }));
    $('memberLog').hidden=!active&&!history.length;
    $('memberLog').open=active>1;
    $('memberResult').hidden=false;
    $('memberSearch').textContent='重新查询';
  }
  async function memberRequest(args){
    const r=await cloud.rpc('housing_admin_member',args);
    if(!r?.ok||r.email!==args.p_email||!r.version||!Array.isArray(r.plans)||!Array.isArray(r.history))
      throw Error(r?.error||'invalid_response');
    return r;
  }
  async function lookupMember(){
    if(!authorized||saving||$('memberSearch').disabled||!$('memberLookup').reportValidity())return;
    clearMember();
    const email=accountInput(),ticket=lookupTicket;
    $('memberSearch').disabled=true;
    $('memberStatus').textContent='正在查询会员权益…';
    try{
      const data=await memberRequest({p_email:email,p_action:'lookup'});
      if(ticket!==lookupTicket||!authorized||email!==accountInput())return;
      renderMember(data);
      $('memberStatus').textContent='';
    }catch(err){
      if(ticket!==lookupTicket||!authorized||memberFailure(err))return;
      $('memberStatus').textContent=memberError(err)||'暂时无法查询，请检查网络后重试。';
    }finally{if(ticket===lookupTicket)$('memberSearch').disabled=false;}
  }
  function updateChange(){
    if(!member||!changeAction)return;
    const {active_count:n,pending_count:codes,metered_used:used}=member;
    const unlimited=$('changeUnlimited').checked;
    $('changeViews').disabled=changeAction!=='reset'||unlimited;
    let impact;
    if(changeAction==='refill'){
      impact='恢复全部按次权益已用的 '+used+' 次。各自的到期时间不变，已查看记录保留。';
    }else if(changeAction==='cancel'){
      impact=n?'立即取消全部 '+n+' 份有效权益，恢复为普通账号。账号和历史记录保留。':'';
      if(codes)impact+=$('changePending').checked?'作废该账号的 '+codes+' 张待兑换码，之后无法使用。':
        '保留 '+codes+' 张待兑换码，用户仍可用它们开通会员。';
    }else{
      const days=$('changeDays'),views=$('changeViews');
      const plan=days.validity.valid&&(unlimited||views.validity.valid)
        ?'立即生效，有效期 '+days.value+' 天，'+(unlimited?'不限次数。':'共 '+views.value+' 次。'):'请填写新权益。';
      impact=(n?'原有 '+n+' 份权益立即失效，剩余天数和次数不累加。':'')+plan+
        (codes?'保留 '+codes+' 张待兑换码。':'');
    }
    $('changeImpact').textContent=impact;
  }
  function openChange(action){
    if(!authorized||!member||member.protected||saving||dialog.open||accountInput()!==member.email)return;
    const {plans,active_count:n,pending_count:codes}=member;
    if(action==='refill'&&!member.metered_used||action==='cancel'&&!n&&!codes)return;
    const reset=action==='reset',cancel=action==='cancel';
    changeAction=action;
    $('changeTitle').textContent=reset?(n?'重置会员':'直接开通会员'):cancel?(n?'取消会员':'作废待兑换码'):'恢复次数';
    $('changeEmail').textContent=member.email;
    $('changeCurrent').textContent=n?(member.unlimited_views?'不限次数':'剩余 '+$('memberBalance').textContent)+
      ' · 最晚 '+localDate(member.expires_at)+' 到期（北京时间）':'普通账号';
    $('resetOptions').hidden=!reset;
    $('changeDays').disabled=!reset;
    $('changeDays').value=n>1?'':plans[0]?.duration_days||30;
    const total=plans.reduce((sum,p)=>sum+(p.max_views||0),0);
    $('changeViews').value=total>1000000?'':total||100;
    $('changeUnlimited').checked=member.unlimited_views;
    $('pendingOption').hidden=!(cancel&&n&&codes);
    $('pendingLabel').textContent='同时作废该账号的 '+codes+' 张待兑换码';
    $('changePending').checked=cancel&&!n;
    $('changeSubmit').className=cancel?'primary destructive':'primary';
    $('changeSubmit').textContent='确认'+(reset?(n?'重置':'开通'):cancel?(n?'取消会员':'作废'):'恢复次数');
    updateChange();
    dialog.showModal();
    if(reset&&window.matchMedia?.('(pointer:fine)').matches)$('changeDays').focus();
    dialog.scrollTop=0;
  }
  function returnFromChange(){
    if(saving)return;
    const uncertain=!!retryChange;
    closeChange();
    if(uncertain)void lookupMember();
  }
  async function submitChange(){
    if(!authorized||!member||member.protected||!dialog.open||!changeAction||saving||
       accountInput()!==member.email||!$('changeForm').reportValidity())return;
    const ticket=lookupTicket;
    if(!retryChange){
      retryChange={p_email:member.email,p_action:changeAction,p_expected_version:member.version,
        p_request_id:crypto.randomUUID(),p_note:$('changeNote').value.trim()};
      if(changeAction==='reset'){
        retryChange.p_duration_days=Number($('changeDays').value);
        retryChange.p_unlimited=$('changeUnlimited').checked;
        retryChange.p_max_views=retryChange.p_unlimited?null:Number($('changeViews').value);
      }
      if(changeAction==='cancel')retryChange.p_revoke_pending=$('changePending').checked;
    }
    const request=retryChange;
    saving=true;
    $('changeFields').disabled=$('changeSubmit').disabled=$('changeBack').disabled=true;
    $('changeStatus').textContent='正在提交…';
    try{
      const data=await memberRequest(request);
      if(!authorized||ticket!==lookupTicket)return;
      const action=$('changeTitle').textContent;
      if(request.p_revoke_pending&&pending?.params.p_email===data.email&&!$('issuedResult').hidden){
        clearIssue();freshOrder();
        $('issueStatus').textContent='已作废该账号的待兑换码，已清除本页显示的旧码。';
      }
      closeChange();
      renderMember(data);
      $('memberStatus').textContent=(data.replayed?'上次操作已生效，没有重复执行。':action+'成功。')+'下方已更新为当前权益。';
    }catch(err){
      if(!authorized||ticket!==lookupTicket||memberFailure(err))return;
      if(memberError(err)){
        clearMember();
        $('memberStatus').textContent=memberError(err);
        $('memberSearch').focus();
      }else{
        $('changeStatus').textContent='暂时无法确认是否生效。重试同一操作不会重复修改，也可返回查询当前权益。';
        $('changeSubmit').textContent='重试同一操作';
      }
    }finally{
      if(ticket===lookupTicket){
        saving=false;
        $('changeSubmit').disabled=$('changeBack').disabled=false;
      }
    }
  }
  $('memberEmail').oninput=()=>clearMember();
  $('memberLookup').onsubmit=event=>{event.preventDefault();return lookupMember();};
  $('memberReset').onclick=()=>openChange('reset');
  $('memberRefill').onclick=()=>openChange('refill');
  $('memberCancel').onclick=()=>openChange('cancel');
  $('changeFields').oninput=updateChange;
  $('changeBack').onclick=returnFromChange;
  dialog.oncancel=event=>{event.preventDefault();returnFromChange();};
  $('changeForm').onsubmit=event=>{event.preventDefault();return submitChange();};
  const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('housing-account'):null;
  $('adminLogout').onclick=async()=>{deny('已退出管理员页面。');channel?.postMessage('logout');try{if(cloud.signOut)await cloud.signOut();else await cloud.client.auth.signOut({scope:'local'});}catch{};};
  channel?.addEventListener('message',()=>deny('账号已退出，请重新登录。'));
  window.addEventListener('storage',e=>{if(e.key===null||e.key?.startsWith('housing-auth-mehbviiakjcbfckonzqk-v2')){const identity=cloud?.sessionStore?.identity();if(identity===knownAuthIdentity)return;knownAuthIdentity=identity;deny('账号状态已变化，正在重新核验。');void check();}});
  cloud?.client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')deny('账号已退出，请重新登录。');});
  window.addEventListener('pagehide',()=>deny('请重新核验管理员权限。'));
  window.addEventListener('pageshow',e=>{if(e.persisted)check();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  setInterval(check,15000);check();
})();
