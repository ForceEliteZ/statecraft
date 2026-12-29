import { argentina, argentinaHearing, drawArgentina, finishHearing } from "./argentina";
import { addDays, clamp, compareDate } from "./calendar";
import { stories, type StoryEffects } from "./data/stories";
import { fallout as reports } from "./data/fallout";
import { chapters, worldEvents } from "./data/chapters";
import { declareWar } from "./military";
import { openStandoff } from "./conflicts";
import { expose } from "./exposure";
import { publish } from "./press";
import { chance, pick, randInt } from "./rng";
import { adjustRelation, allocId, applyEffects, nationName, pushNews } from "./state";
import type { Chronicle, Dispatch, GameState } from "./types";

export function newChronicle(seed:number,day=0):Chronicle {
  return {next:day+32+Math.abs(seed%15),abroad:day+62+Math.abs(seed%13),seen:[],history:[],intel:0,votes:[],incidents:{}};
}

export function storyView(g:GameState,d:Dispatch) {
  const world=d.phase==="world";
  if(d.story===argentina.id) return d.phase==="opening"?argentina:argentinaHearing(g,d.choice!);
  const source=stories[d.story-1];
  if(d.phase==="opening") return source;
  const [title,body,a,b]=world ? worldEvents[-d.story-1] : chapters[d.story];
  const prior=world ? undefined : source.options[d.choice!];
  const options=[a,b].map(([label,effects],i)=>({
    label,effects,approach:world ? (i?"National interest":"Cooperation") : "Cabinet decision",
    risk:world ? (i?"Relations −6":"Relations +7") : "",
  }));
  if(world) options.push({label:"Stay out of the dispute",effects:{worldTension:2},approach:"Neutrality",risk:"Relations −1"});
  return {title,body,category:world?"World dispatch":"Aftermath",agencies:world?
    "Foreign office · "+nationName(g,d.country):source.agencies,options,
    prior,origin:world ? undefined:source.title};
}

export function recordIncident(g:GameState,id:string,reason:string) {
  g.chronicle.incidents[id]={reason,until:g.dayIndex+45};
}

function log(g:GameState,line:string) {
  const history=g.chronicle.history;
  history.unshift("Day "+g.dayIndex+" · "+line);
  history.length=Math.min(history.length,16);
}

function change(g:GameState,e:StoryEffects) {
  applyEffects(g,g.player.nationId,e,true);
  g.force.readiness=clamp(g.force.readiness+(e.readiness??0),0,100);
  g.chronicle.intel=clamp(g.chronicle.intel+(e.intel??0),0,100);
}

const elections=["5:1","15:1","24:0"];
export function storyConflict(g:GameState,id:string,i:number) {
  const d=g.chronicle.active;
  if(!d || d.id!==id || d.phase!=="opening") return;
  const targets:Record<string,string>={"1:1":"cub","6:0":"arg","9:0":"cze","17:1":"rus"};
  const target=targets[d.story+":"+i];
  if(target && !g.wars.some(w=>w.active && [w.attackerId,w.defenderId].includes(target) &&
    [w.attackerId,w.defenderId].includes(g.player.nationId))) return target;
}

export function chooseStory(g:GameState,id:string,i:number) {
  const desk=g.chronicle,d=desk.active;
  if(!d || d.id!==id || d.due<=g.dayIndex) return "This dispatch has expired.";
  const view=storyView(g,d),option=view.options[i];
  if(!Number.isInteger(i)||!option) return "Invalid choice.";
  const home=g.player.nationId;
  const german=d.story===argentina.id;
  if(german && (g.era!=="coldwar" || home!=="deu")) return "This case is unavailable.";
  const story=german?argentina:stories[d.story-1];
  const conflict=storyConflict(g,id,i);
  if(conflict && !declareWar(g,home,conflict)) return "A truce prevents this escalation.";
  change(g,option.effects);
  let reaction="";
  const key=d.story+":"+i;
  if(d.phase==="opening") {
    const delay=german?7:key==="10:1"?2:randInt(g,6,14);
    desk.follow={...d,id:allocId(g,"chapter"),phase:"consequence",choice:i,due:g.dayIndex+delay};
    reaction="A second briefing is expected in "+delay+" days.";
    if(key==="24:0") scheduleElection(g);
    const target=story.target;
    if(target && g.nations[target] && g.sovereignty[target]?.status!=="annexed") {
      const severity=option.effects.worldTension??0;
      adjustRelation(g,home,target,severity>=18?-14:severity<0?6:-4);
      if([1,4,6,8,14,17].includes(d.story)) recordIncident(g,target,story.title);
      if(severity>=18) openStandoff(g,target,home,60);
      if(["6:2","8:2","9:1","19:2","4:1"].includes(key) && chance(g,.4))
        expose(g,home,target,story.title,2);
    }
  } else if(german) {
    reaction=finishHearing(g,d.choice!,i);
  } else if(d.phase==="world") {
    adjustRelation(g,home,d.country,[7,-6,-1][i]);
    applyEffects(g,d.country,{stability:[4,-4,-2][i]},false);
    reaction=nationName(g,d.country)+(i===0?" welcomes the agreement.":i===1?" recalls its envoy for talks.":" seeks help elsewhere.");
  } else {
    if(elections.includes(key)) scheduleElection(g);
    if(key==="1:1") {
      g.player.defcon=Math.min(2,g.player.defcon) as 1|2;
      openStandoff(g,"rus",home,72);
    }
    if(key==="1:0"||key==="17:1") {
      for(const s of g.standoffs) if([s.targetId,s.aggressorId].includes(home) &&
        [s.targetId,s.aggressorId].includes("rus")) s.active=false;
      adjustRelation(g,home,"rus",12);
    }
    if(key==="17:0") adjustRelation(g,home,"usa",20);
    if(key==="14:1") adjustRelation(g,home,"usa",10);
    if(key==="19:1") for(const n of Object.keys(g.nations)) if(n!==home) applyEffects(g,n,{economy:-2},false);
    reaction=option.effects.authoritarian ? "Foreign correspondents report a shift in executive power." :
      (option.effects.worldTension??0)>0 ? "Neighboring governments raise their alert levels." : "The cabinet has issued its final orders.";
  }
  const line=german && d.phase==="consequence"?reaction:view.title+" · "+option.label;
  publish(g,view.title,option.label,reaction);
  log(g,line);
  g.player.decisionsTaken++;
  delete desk.active;
  if(g.pendingAutoPause===view.title) g.pendingAutoPause=null;
  return null;
}

function scheduleElection(g:GameState) {
  const date=addDays(g.date,30);
  if(compareDate(date,g.player.nextElection)<0) g.player.nextElection=date;
  g.player.electionsSuspended=false;
}

export function tickStories(g:GameState) {
  const desk=g.chronicle,day=g.dayIndex,home=g.player.nationId;
  if(g.gameOver) return;
  if(desk.active && day>=desk.active.due) {
    const title=storyView(g,desk.active).title;
    delete desk.active;
    change(g,{approval:-3,legislativeSupport:-2});
    log(g,title+" · Deadline missed");
    pushNews(g,title+" left unanswered. Approval −3, legislative support −2.","major");
  }
  if(desk.active || g.pendingAutoPause || g.hotline || g.launch || g.peaceConference || g.postWarTally) return;
  let event:Dispatch|undefined;
  if(desk.follow && day>=desk.follow.due) {
    event={...desk.follow,due:day+12};
    delete desk.follow;
    if(event.story!==argentina.id) {
      const prior=stories[event.story-1].options[event.choice!];
      const e=prior.effects;
      event.setback=chance(g,clamp(.42+(e.authoritarian??0)/100+(e.worldTension??0)/150-desk.intel/400,.12,.9));
      if(event.setback) {
        const fallout=e.authoritarian ? {stability:-4,legislativeSupport:-4} :
          (e.worldTension??0)>=10 ? {worldTension:6,economy:-3} : {approval:-3,legislativeSupport:-3};
        change(g,fallout);
        event.fallout=e.authoritarian?"Stability −4 · Legislative support −4":
          (e.worldTension??0)>=10?"Tension +6 · Economy −3":"Approval −3 · Legislative support −3";
        const report=reports[event.story][event.choice!];
        event.fallout=report+" "+event.fallout;
        pushNews(g,report,"major","world");
        log(g,event.fallout);
      } else change(g,{politicalCapital:3});
    }
  } else if(!desk.follow && drawArgentina(g)) {
    event={id:allocId(g,"dispatch"),country:home,story:argentina.id,phase:"opening",due:day+14};
  } else if(!desk.follow && day>=desk.next) {
    const pool=stories.filter(s=>s.nation===home && s.era===g.era && !desk.seen.includes(s.id));
    if(pool.length) {
      const s=pick(g,pool);
      desk.seen.push(s.id);
      event={id:allocId(g,"dispatch"),country:home,story:s.id,phase:"opening",due:day+14};
    }
    desk.next=day+randInt(g,72,105);
  } else if(!desk.follow && day>=desk.abroad) {
    const countries=Object.keys(g.nations).filter(id=>id!==home && g.sovereignty[id]?.status!=="annexed");
    const recent=desk.seen.filter(id=>id<0).slice(-5);
    const pool=worldEvents.map((_,i)=>-1-i).filter(id=>!recent.includes(id));
    if(countries.length) {
      const story=pick(g,pool);
      desk.seen=[...desk.seen.filter(id=>id>0),...recent,story];
      event={id:allocId(g,"dispatch"),country:pick(g,countries),story,phase:"world",due:day+12};
    }
    desk.abroad=day+randInt(g,36,60);
  }
  if(!event) return;
  desk.active=event;
  const title=storyView(g,event).title;
  pushNews(g,nationName(g,event.country)+" · "+title,"major","alert");
  if(g.autoPause.crises) g.pendingAutoPause=title;
}
