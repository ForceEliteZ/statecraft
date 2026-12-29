import { legalProfileFor } from "./aiDiplomacy";
import { adjustRelation, allocId, getRelation, nationName, pushNews } from "./state";
import { chance, pick } from "./rng";
import type { Exposure, GameState } from "./types";

export function exposureRisk(coverage:number) {
  return .18 + (100-coverage)/400;
}

export const flagRisk = (coverage:number) => .2 + (100-coverage)/380;
export const technicalRisk = (coverage:number) => .16 + (100-coverage)/400;
export const theftRisk = (coverage:number,unlocked:boolean) =>
  .22 + (100-Math.min(100,coverage+3))/350 + (unlocked ? .08 : 0);

// Detection belongs to the operation. This handles the public consequences once attribution is confirmed.
export function expose(s:GameState,actor:string,target:string,activity:string,severity:1|2|3) {
  const home = s.player.nationId;
  const result:Exposure = {id:allocId(s,"case"),day:s.dayIndex,actor,target,activity,critics:[],sanctions:[]};
  const reactions = Object.keys(s.nations).filter(id => id!==actor && id!==target && id!==home &&
    s.sovereignty[id]?.status !== "annexed").map(id => {
      const doctrine = legalProfileFor(s,id);
      const alignment = getRelation(s,id,target) - getRelation(s,id,actor);
      return {id, score:alignment+severity*12+doctrine.humanitarianWeight*16, willingness:doctrine.sanctionWillingness};
    }).sort((a,b)=>b.score-a.score);
  for (const {id,score,willingness} of reactions.slice(0,3+severity*2)) {
    if (score < 20) continue;
    result.critics.push(id);
    adjustRelation(s,id,actor,-severity-1);
    if (severity<2 || score<65 || willingness<.5 || result.sanctions.length>=2) continue;
    const list = s.sanctions[id] ??= [];
    if (!list.includes(actor)) {
      list.push(actor);
      result.sanctions.push(id);
      s.nations[actor].economy = Math.max(0,s.nations[actor].economy-1);
    }
  }
  if(target===home) s.chronicle.incidents[actor]={reason:activity,until:s.dayIndex+45};
  s.exposures.unshift(result);
  s.exposures.length = Math.min(s.exposures.length,16);
  const lead = result.critics[0];
  pushNews(s,nationName(s,actor)+" exposed in "+nationName(s,target)+" · "+activity+
    (lead ? ". "+nationName(s,lead)+" leads condemnation by "+result.critics.length+" governments." : ".")+
    (result.sanctions.length ? " New sanctions from "+result.sanctions.map(id=>nationName(s,id)).join(", ")+ "." : ""),
    "major","world");
  if (actor===home || target===home) {
    s.paused = true;
    s.pendingAutoPause ??= "Intelligence exposure";
  }
  return result;
}

export function respondExposure(s:GameState,id:string,response:NonNullable<Exposure["response"]>) {
  const c = s.exposures.find(r=>r.id===id);
  if (!c || c.response || s.dayIndex>=c.day+12) return "This case is closed.";
  const home = s.player.nationId;
  if (c.actor===home) {
    if (response==="recall") {
      s.networks = s.networks.filter(n=>n.ownerId!==home || n.targetId!==c.target);
      adjustRelation(s,home,c.target,6);
      for (const critic of c.critics) adjustRelation(s,home,critic,1);
      s.worldTension = Math.max(0,s.worldTension-2);
    } else if (response==="deny") {
      adjustRelation(s,home,c.target,-4);
      s.worldTension = Math.min(100,s.worldTension+2);
    } else return "Choose a response to the allegations.";
  } else if (response==="condemn") {
    adjustRelation(s,home,c.actor,-7);
    if (c.target!==home) adjustRelation(s,home,c.target,4);
    else s.networks = s.networks.filter(n=>n.ownerId!==c.actor || n.targetId!==home);
    c.critics.push(home);
  } else if (response==="mediate") {
    if (s.player.politicalCapital<3) return "Need 3 political capital.";
    s.player.politicalCapital-=3;
    s.worldTension = Math.max(0,s.worldTension-2);
    adjustRelation(s,c.actor,c.target,3);
  } else return "Choose a diplomatic response.";
  c.response = response;
  s.player.decisionsTaken++;
  if (s.pendingAutoPause==="Intelligence exposure") s.pendingAutoPause = null;
  const reaction = {recall:"recalls its network",deny:"denies responsibility",condemn:"condemns the operation",mediate:"opens private talks"};
  pushNews(s,nationName(s,home)+" "+reaction[response]+" over "+c.activity+" in "+nationName(s,c.target)+".","major","world");
  return null;
}

// One global opportunity per week keeps foreign reports independent of country count.
export function tickForeignOperations(s:GameState) {
  if (s.dayIndex<35 || s.dayIndex%7 || s.gameOver) return;
  const ready = s.networks.filter(n=>n.ownerId!==s.player.nationId && n.coverage>=20 &&
    s.sovereignty[n.ownerId]?.status!=="annexed" && s.sovereignty[n.targetId]?.status!=="annexed");
  if (!ready.length) return;
  const network = pick(s,ready);
  const {ownerId:actor,targetId:target} = network;
  const incident = chance(s,.35);
  const n = s.nations[target];
  if (incident) n.economy = Math.max(0,n.economy-1);
  else n.stability = Math.max(0,n.stability-.6);
  if (!chance(s,exposureRisk(network.coverage))) return;
  network.coverage = Math.max(0,network.coverage-18);
  adjustRelation(s,actor,target,-12);
  s.worldTension = Math.min(100,s.worldTension+2);
  expose(s,actor,target,incident ? "industrial sabotage" : "political espionage",incident ? 2 : 1);
}
