import { travelDays, type GameState } from "../engine";
import type { Point } from "./camera";

// A drag uses the stack that was grabbed, even if reinforcements arrive mid-gesture.
export function deploymentPreview(game:GameState, origin:string, ids:string[], destination:string|null) {
  if (!destination || !game.nations[destination] || destination===origin) return null;
  const units=game.units.filter(u=>ids.includes(u.id) && u.type!=="nuclear" && !u.transit &&
    u.locationId===origin && u.ownerId===game.player.nationId);
  if (!units.length || units.length!==ids.length) return null;
  const eta=units.map(u=>travelDays(game,u,destination));
  const first=Math.min(...eta), last=Math.max(...eta);
  return {destination,ids,days:first===last ? last+"d" : first+"–"+last+"d",
    tension:destination===game.player.nationId ? 0 : ids.length};
}

export function routePoint(a:Point,b:Point,t:number) {
  const bend=Math.min(66,Math.hypot(b.x-a.x,b.y-a.y)*.19);
  return {x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t - bend*4*t*(1-t)};
}

export function routePath(a:Point,b:Point) {
  const mid=routePoint(a,b,.5);
  return "M"+a.x+" "+a.y+"Q"+mid.x+" "+(2*mid.y-(a.y+b.y)/2)+" "+b.x+" "+b.y;
}
