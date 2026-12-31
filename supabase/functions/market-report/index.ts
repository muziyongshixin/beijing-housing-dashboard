import {assembleReport,communityParts,combineCommunities,combineTrends} from './compute.mjs';
import {shiftMonth} from './contract.mjs';
import {createMarketHandler} from './handler.mjs';
import manifest from './public-history-manifest.json' with {type:'json'};
const url=Deno.env.get('SUPABASE_URL')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
async function rpc(name:string,args:unknown){
  const r=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(100000)});
  const body=await r.json();if(!r.ok||body?.error)throw Error(body?.error||'database_unavailable');return body;
}
Deno.serve(createMarketHandler({manifest,publicBase:Deno.env.get('MARKET_PUBLIC_BASE_V2')||'',rpc,computeParts:async(args)=>{
    const runPart=async (part:string)=>{
      // A cold worker can exhaust its budget. Retry just that calculation once,
      // inside the same lease, before the single server-side charge.
      const bodyText=JSON.stringify({...args,part});
      const deadline=AbortSignal.timeout(110000);
      for(let attempt=0;attempt<2;attempt++){
        const response=await fetch(url+'/functions/v1/market-compute',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:bodyText,signal:deadline});
        const body=await response.json();
        if(body.code==='WORKER_RESOURCE_LIMIT'){
          if(!attempt)continue;
          throw Error('compute_resource_limit');
        }
        if(!response.ok||body.error)throw Error(body.error||'compute_unavailable');
        return body;
      }
    };
    const {params}=args;
    const large=params.window>=18||shiftMonth(params.base_start,24)<=params.base_end;
    const split=params.window>=12&&shiftMonth(params.trend_start,24)<=params.current_end;
    const runTrend=(part:string)=>split?
      Promise.all([runPart(part+'_first'),runPart(part+'_last')]).then(pair=>combineTrends(params,pair)):
      runPart(part);
    const parts=await Promise.all([
      runPart('summary_global'),
      large?Promise.all(communityParts.map(runPart)).then(combineCommunities):runPart('summary_communities'),
      runTrend('city_trend'),runTrend('district_trends')
    ]);
    return assembleReport(parts);
  },
  authenticate:async(request:Request)=>{
    const bearer=request.headers.get('authorization')||'';if(!bearer.startsWith('Bearer '))return null;
    const r=await fetch(url+'/auth/v1/user',{headers:{apikey:service,Authorization:bearer},signal:AbortSignal.timeout(10000)});
    if(!r.ok)return null;const user=await r.json();return user.email_confirmed_at&&!user.is_anonymous?user.id:null;
  }}));
