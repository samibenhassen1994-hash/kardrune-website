import {userFromRequest,failure,json} from './_lib/auth.js';
import {ensureNameChoices,publicNameFor,isGuestDisplayName} from './_lib/name_store.js';
export async function onRequestGet({request,env}){
 try{
  const user=await userFromRequest(request,env);
  if(!env.DB)return json({error:'D1 not configured'},503);
  await env.DB.prepare('INSERT OR IGNORE INTO players (uid, display_name) VALUES (?,?)').bind(user.uid,user.name).run();
  await ensureNameChoices(env);
  const {name,guestName}=await publicNameFor(env,user);
  const player=await env.DB.prepare('SELECT uid,display_name,avatar,created_at FROM players WHERE uid=?').bind(user.uid).first();
  const role=await env.DB.prepare('SELECT role FROM player_roles WHERE uid=?').bind(user.uid).first();
  const alias=guestName??(name===null&&isGuestDisplayName(player?.display_name)?player.display_name:null);
  return json({player,nameChosen:name!==null,guestName:alias,role:role?.role||'player'});
 }catch(e){return failure(e)}
}
