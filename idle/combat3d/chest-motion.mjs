// The server/game clock controls completion; the pose is cosmetic.
export function chestMotionTime(opening,now,duration){
 if(!Number.isFinite(opening?.start)||!Number.isFinite(now))return null;
 return Math.max(0,Math.min(duration,(now-opening.start)*duration/2.5));
}
