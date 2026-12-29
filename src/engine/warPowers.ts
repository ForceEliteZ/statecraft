import { storyConflict, storyView } from "./stories";
import { chamber } from "./legislation";
import { commandMenuKind } from "./ideology";
import { casusBelliAgainst, applyCasusBelliWarBonus } from "./black-ops";
import { hasPact } from "./pacts";
import { warSide } from "./warSides";
import { clamp } from "./calendar";
import { randInt } from "./rng";
import { cloneState, getRelation, nationName, pushNews } from "./state";
import type { Division, GameAction, GameState, Grounds, Mandate } from "./types";

export interface Intent { target:string; kind:"Declaration"|"Intervention"|"First strike"; ally?:string; incident?:string }
export function warIntent(g:GameState,a:GameAction):Intent|undefined {
  const home=g.player.nationId;
  switch(a.type) {
    case "choose_story": {
      const target=storyConflict(g,a.id,a.choice);
      if(target) return {kind:"Declaration",target,incident:storyView(g,g.chronicle.active!).title};
      break;
    }
    case "declare_war": return {target:a.targetId,kind:"Declaration"};
    case "intervene_war": {
      const w=g.wars.find(w=>w.id===a.warId && w.active);
      if(w) return {kind:"Intervention",target:a.side==="attacker"?w.defenderId:w.attackerId,
        ally:a.side==="attacker"?w.attackerId:w.defenderId};
      break;
    }
    case "intervene_standoff": {
      const s=g.standoffs.find(s=>s.active && s.id===a.standoffId);
      if(s) return {kind:"Intervention",target:a.side==="aggressor"?s.targetId:s.aggressorId,
        ally:a.side==="aggressor"?s.aggressorId:s.targetId};
      break;
    }
    case "reply": {
      const r=g.foreignOffice.pending;
      if(a.reply==="accept" && r?.id===a.id && r.kind==="war") {
        const w=g.wars.find(w=>w.id===r.warId);
        if(w) return {kind:"Intervention",target:w.attackerId===r.from?w.defenderId:w.attackerId,ally:r.from};
      }
      break;
    }
    case "resolve_crisis": {
      const c=g.crises.find(c=>c.id===a.crisisId && !c.resolved);
      const target=c?.options.find(o=>o.id===a.optionId)?.warTargetId;
      if(target) return {kind:"Declaration",target,incident:c?.title};
      break;
    }
    case "commit_launch": {
      const l=g.launch;
      if(!l || l.retaliation || g.wars.some(w=>w.active && warSide(w,home) && warSide(w,l.targetId) &&
        warSide(w,home)!==warSide(w,l.targetId))) return;
      return {kind:"First strike",target:l.targetId,incident:g.crises.find(c=>c.id===l.response?.crisisId)?.title};
    }
  }
}

export function grounds(g:GameState,i:Intent) {
  const list:{id:Grounds; label:string; detail:string; support:number}[]=[];
  const record=g.chronicle.incidents[i.target];
  const evidence=i.incident ?? (record?.until>g.dayIndex ? record.reason : undefined)
    ?? g.crises.find(c=>!c.resolved && c.playerFacing && c.counterpartId===i.target)?.title;
  if(evidence) list.push({id:"incident",label:"Respond to an incident",detail:evidence,support:24});
  if(i.ally) list.push({id:"assistance",label:"Support "+nationName(g,i.ally),
    detail:"Enter the conflict on this government's side.",support:hasPact(g,g.player.nationId,i.ally,"alliance")?25:13});
  if(casusBelliAgainst(g,i.target)) list.push({id:"pretext",label:"Cite the staged incident",
    detail:"Public support rises, but the postwar review will record a false pretext.",support:19});
  list.push({id:"security",label:"Preventive action",detail:"Argue a strategic threat. Without evidence this counts as aggression.",support:0});
  return list;
}

export function forecast(g:GameState,i:Intent,m:Mandate) {
  const p=g.player,n=g.nations[p.nationId];
  const reason=grounds(g,i).find(r=>r.id===m.basis);
  const council=commandMenuKind(g)==="dictator_decree";
  const cost=m.lobby?14:0;
  const support=14+n.legislativeSupport*.4+n.approval*.2-n.warExhaustion*.25+
    clamp(-getRelation(g,p.nationId,i.target)/10,-10,8)+(reason?.support??0)+(m.lobby?18:0)
    -(hasPact(g,p.nationId,i.target)?16:0);
  const wait=p.cooldowns["motion_"+i.target];
  const blocked=!reason?"No evidence for these grounds.":
    !g.nations[i.target] || i.target===p.nationId || g.sovereignty[i.target]?.status==="annexed"?"Invalid foreign government.":
    i.kind==="Declaration" && g.wars.some(w=>w.active && warSide(w,p.nationId) && warSide(w,i.target))?
      "Both countries are already in the same conflict.":
    g.wars.some(w=>!w.active && (w.truceUntilDay??0)>g.dayIndex &&
      [w.attackerId,w.defenderId].includes(i.target) && [w.attackerId,w.defenderId].includes(p.nationId))?"A truce is still in force.":
    wait?"Another vote is possible in "+wait+" days.":
    p.politicalCapital<cost?"Insufficient capital.":null;
  const house=clamp(Math.round(support),1,99);
  return {council,chamber:chamber(g),house,senate:!council&&p.nationId==="usa"?Math.max(1,house-2):undefined,
    reason,cost,blocked};
}

export function divisionText(v:Division) {
  const tally=v.house===undefined?v.chamber+" decree":v.senate===undefined?v.chamber+" "+v.house+"%":
    "House "+v.house+"% · Senate "+v.senate+"%";
  return tally+(v.passed?" · Approved":" · Rejected");
}

export function decideWar(before:GameState,proposed:GameState,i:Intent,m?:Mandate) {
  if(!m) return {state:before,error:"Submit grounds for war and obtain authorization."};
  const f=forecast(before,i,m);
  if(f.blocked || !f.reason) return {state:before,error:f.blocked??"Missing grounds."};
  // Roll from the pre-action seed, even if a proposed escalation also consumes randomness.
  const roll={rngState:before.rngState};
  const vote=(n:number)=>clamp(n+randInt(roll,-6,6),1,99);
  const house=f.council?undefined:vote(f.house);
  const senate=f.senate===undefined?undefined:vote(f.senate);
  const passed=Math.min(house??100,senate??100)>50;
  const state=passed?proposed:cloneState(before);
  if(!passed) state.rngState=roll.rngState;
  if(passed && !f.council) for(let n=0;n<(senate===undefined?1:2);n++) randInt(state,-6,6);
  state.player.politicalCapital-=f.cost;
  const result:Division={day:state.dayIndex,target:i.target,reason:f.reason.label,chamber:f.chamber,passed,house,senate};
  state.chronicle.votes=[result,...state.chronicle.votes].slice(0,12);
  const home=state.player.nationId;
  if(!passed) {
    state.player.cooldowns["motion_"+i.target]=14;
    state.nations[home].legislativeSupport=Math.max(0,state.nations[home].legislativeSupport-3);
  } else {
    const justification=m.basis==="security"?"unprovoked":m.basis==="pretext"?"false_flag":"casus_belli";
    if(i.kind==="First strike") {
      const flight=state.strikes.find(s=>!before.strikes.some(old=>old.id===s.id));
      if(flight) flight.justification=justification;
    } else {
      const w=state.wars.find(w=>w.active && warSide(w,home) && warSide(w,i.target) && warSide(w,home)!==warSide(w,i.target));
      if(w) w.justification=justification;
    }
    if(m.basis==="pretext") {
      applyCasusBelliWarBonus(state,i.target);
      state.blackOps.casusBelli=null;
    }
    if(f.council) state.nations[home].stability=Math.max(0,state.nations[home].stability-4);
  }
  pushNews(state,i.kind+" against "+nationName(state,i.target)+" · "+result.reason+" · "+divisionText(result),"major","alert");
  return {state,error:null};
}
