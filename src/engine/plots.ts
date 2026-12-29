import { expose } from "./exposure";
import { chance } from "./rng";
import { adjustRelation, applyEffects, nationName, pushNews } from "./state";
import type { GameState } from "./types";

// Abstract political outcomes only. No operational choices or named individuals.
export function plotBlock(g:GameState,target:string) {
  const home=g.player.nationId;
  if(!g.nations[target] || home===target || g.sovereignty[target]?.status==="annexed") return "No foreign government.";
  if(g.chronicle.plot || g.leadership.active) return "A leadership case is open.";
  if(g.player.cooldowns.leadershipPlot) return "Council review · "+g.player.cooldowns.leadershipPlot+"d";
  if(g.player.politicalCapital<22 || g.nations[home].treasury<24) return "Requires 22 capital and 24 treasury.";
  return null;
}

export function orderPlot(g:GameState,target:string) {
  const blocked=plotBlock(g,target);
  if(blocked) return blocked;
  g.player.politicalCapital-=22;
  g.nations[g.player.nationId].treasury-=24;
  g.player.cooldowns.leadershipPlot=730;
  g.chronicle.plot={target,due:g.dayIndex+5,phase:"ordered"};
  g.player.decisionsTaken++;
  return null;
}

export function withdrawPlot(g:GameState) {
  if(g.chronicle.plot?.phase!=="ordered") return "The decision can no longer be withdrawn.";
  delete g.chronicle.plot;
  g.chronicle.lastReport="Order withdrawn. The council retains the sealed file.";
  g.player.cooldowns.leadershipPlot=90;
  return null;
}

export function tickPlot(g:GameState) {
  const c=g.chronicle.plot;
  if(!c || g.dayIndex<c.due || g.gameOver) return;
  const home=g.player.nationId,name=nationName(g,c.target);
  if(c.phase==="ordered") {
    if(g.sovereignty[c.target]?.status==="annexed") {
      withdrawPlot(g);
      return;
    }
    c.phase="inquiry";
    c.fatal=chance(g,.25);
    c.due=g.dayIndex+9;
    if(c.fatal) g.leadership.successors[c.target]=(g.leadership.successors[c.target]??0)+1;
    applyEffects(g,c.target,{stability:c.fatal?-14:-5,legislativeSupport:c.fatal?-7:4,worldTension:c.fatal?12:6},false);
    const result=c.fatal?"A successor takes office after the assassination.":"The head of government survives an assassination attempt.";
    g.chronicle.lastReport=name+" · "+result+" An independent inquiry opens.";
    pushNews(g,g.chronicle.lastReport,"crisis","alert");
    if(g.autoPause.crises) g.pendingAutoPause??="Leadership incident";
    return;
  }
  const caught=chance(g,.65);
  if(caught) {
    adjustRelation(g,home,c.target,-55);
    const sanctions=g.sanctions[c.target]??=[];
    if(!sanctions.includes(home)) sanctions.push(home);
    applyEffects(g,home,{approval:-14,stability:-8,legislativeSupport:-16,worldTension:16},true);
    expose(g,home,c.target,c.fatal?"leadership assassination":"attempted assassination",3);
  } else pushNews(g,name+" closes its inquiry without establishing foreign responsibility.","major");
  const line=name+" · "+(c.fatal?"Assassination":"Failed attempt")+
    (caught?" attributed to your government. Sanctions imposed.":" · Inquiry inconclusive.");
  g.chronicle.lastReport=line;
  g.leadership.history=["Day "+g.dayIndex+" · "+line,...g.leadership.history].slice(0,6);
  g.leadership.nextCheck=Math.max(g.leadership.nextCheck,g.dayIndex+365);
  delete g.chronicle.plot;
}
