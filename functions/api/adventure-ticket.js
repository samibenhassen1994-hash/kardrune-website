import {context,json,failure} from './_lib/pvp.js';
import {publicNameFor} from './_lib/name_store.js';
export async function onRequestPost({request,env}){
 try{
  if(env.ADVENTURE_LIVE!=='true'||!env.LIVE_PVP_URL)return json({practice:true});
  const user=await context(request,env),ticket=crypto.randomUUID();
  if(user.isAnonymous)await publicNameFor(env,user);
  await env.DB.prepare('INSERT INTO adventure_tickets(uid,ticket,expires_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET ticket=excluded.ticket,expires_at=excluded.expires_at').bind(user.uid,ticket,Date.now()+120000).run();
  const url=new URL('/adventure',env.LIVE_PVP_URL);url.protocol='wss:';
  return json({url:url.href,ticket});
 }catch(e){return failure(e);}
}

export async function onRequestGet({request,env}){
 try{
  if(env.ADVENTURE_LIVE!=='true'||!env.LIVE_PVP_URL)return json({practice:true});
  const user=await context(request,env);
  const now=Date.now(),start=now-now%86400000,resetAt=start+86400000;
  const row=await env.DB.prepare('SELECT count(*) AS used FROM adventure_extractions WHERE uid=? AND created_at>=? AND created_at<?')
   .bind(user.uid,start,resetAt).first();
  return Response.json({remaining:Math.max(0,2-row.used),now,resetAt},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return failure(e);}
}
