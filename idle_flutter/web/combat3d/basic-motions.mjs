export const BASIC_MOTIONS={physical:'motion_96a78c5140272b6f7248',magic:'motion_d5782f718c4163410255',magicCritical:'motion_52743d34fe617a3d3694',dodge:'motion_3920e85ca363831f02de',hit:'motion_7192242e7163e5a6ef84'};
export const PHYSICAL_HEROES=new Set(['dren','kael','rhea','tor','sam','nyra','athena','ares','poseidon']);
export async function prepareBasicMotions(fighter,hero,motions,library,retarget){
 const keys=PHYSICAL_HEROES.has(hero)?['physical','dodge','hit']:['magic','magicCritical','dodge','hit'];
 for(const key of keys){const id=BASIC_MOTIONS[key];if(!fighter.actions[id]){const data=await library.get(motions.find(m=>m.id===id));const {clip}=retarget(data,fighter.rig,id);fighter.actions[id]=fighter.mixer.clipAction(clip);}}
 const attack=PHYSICAL_HEROES.has(hero)?BASIC_MOTIONS.physical:BASIC_MOTIONS.magic;
 return {attack,critical:PHYSICAL_HEROES.has(hero)?attack:BASIC_MOTIONS.magicCritical,dodge:BASIC_MOTIONS.dodge,hit:BASIC_MOTIONS.hit};
}
