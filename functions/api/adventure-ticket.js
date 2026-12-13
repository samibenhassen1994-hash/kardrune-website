import {context,json,failure} from './_lib/pvp.js';
export async function onRequestPost({request,env}){
 try{
  if(env.ADVENTURE_LIVE!=='true'||!env.LIVE_PVP_URL)return json({practice:true});
  const user=await context(request,env),ticket=crypto.randomUUID();
  await env.DB.prepare('INSERT INTO adventure_tickets(uid,ticket,expires_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET ticket=excluded.ticket,expires_at=excluded.expires_at').bind(user.uid,ticket,Date.now()+120000).run();
  const url=new URL('/adventure',env.LIVE_PVP_URL);url.protocol='wss:';
  return json({url:url.href,ticket});
 }catch(e){return failure(e);}
}
